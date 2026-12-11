from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event as sa_event
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app


@pytest.fixture
def client(tmp_path):
    db_file = tmp_path / "test_bookings.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def _register_and_login(client: TestClient, email: str, password: str, role: str) -> dict[str, str]:
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "password": password, "role": role},
    )
    assert reg.status_code == 201
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _dt_offset(days: int = 10, hours: int = 0) -> str:
    return (
        (datetime.now(timezone.utc) + timedelta(days=days, hours=hours))
        .replace(microsecond=0, tzinfo=None)
        .isoformat()
    )


def _create_event(
    client: TestClient,
    admin_headers: dict[str, str],
    event_code: str = "EVT-BK-1",
    days_offset: int = 10,
    ticket_price: float = 50.0,
    seats_available: int = 20,
) -> dict:
    resp = client.post(
        "/api/events",
        json={
            "event_code": event_code,
            "name": "Symphony Night",
            "venue": "Grand Hall",
            "category": "Music",
            "date_time": _dt_offset(days=days_offset),
            "ticket_price": ticket_price,
            "seats_available": seats_available,
        },
        headers=admin_headers,
    )
    assert resp.status_code == 201
    return resp.json()


def test_book_tickets_decreases_seats_and_stores_booking_snapshot(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    user_headers = _register_and_login(client, "alice@example.com", "pass123", "user")

    event = _create_event(client, admin_headers, ticket_price=60.0, seats_available=10)

    no_auth = client.post(f"/api/events/{event['id']}/book", json={"tickets": 2})
    assert no_auth.status_code == 401

    resp = client.post(
        f"/api/events/{event['id']}/book",
        json={"tickets": 2},
        headers=user_headers,
    )
    assert resp.status_code == 201
    booking = resp.json()
    assert isinstance(booking["id"], int)
    assert booking["event_id"] == event["id"]
    assert isinstance(booking["user_id"], int)
    assert booking["tickets"] == 2
    assert booking["total_price"] == 120.0
    assert booking["status"] == "confirmed"
    assert "booked_at" in booking

    # Remaining seats decreased
    events = client.get("/api/events").json()
    updated_event = next(e for e in events if e["id"] == event["id"])
    assert updated_event["seats_available"] == 8

    # Price change on event does not alter existing booking total_price
    client.put(
        f"/api/events/{event['id']}",
        json={
            "event_code": event["event_code"],
            "name": event["name"],
            "venue": event["venue"],
            "category": event["category"],
            "date_time": event["date_time"],
            "ticket_price": 99.0,
            "seats_available": 8,
        },
        headers=admin_headers,
    )
    my_bookings = client.get("/api/bookings/me", headers=user_headers).json()
    assert my_bookings[0]["total_price"] == 120.0


def test_book_tickets_rejects_invalid_counts_overbooking_and_past_events(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    user_headers = _register_and_login(client, "bob@example.com", "pass123", "user")

    upcoming = _create_event(
        client, admin_headers, event_code="EVT-UP", days_offset=5, seats_available=5
    )
    past = _create_event(
        client, admin_headers, event_code="EVT-PAST", days_offset=-2, seats_available=10
    )

    for bad_payload in [{"tickets": 0}, {"tickets": -3}, {"tickets": 1.5}, {"tickets": "two"}]:
        resp = client.post(
            f"/api/events/{upcoming['id']}/book",
            json=bad_payload,
            headers=user_headers,
        )
        assert resp.status_code in (400, 422)

    overbook = client.post(
        f"/api/events/{upcoming['id']}/book",
        json={"tickets": 6},
        headers=user_headers,
    )
    assert overbook.status_code == 400
    assert "seats" in overbook.json()["detail"].lower()

    past_resp = client.post(
        f"/api/events/{past['id']}/book",
        json={"tickets": 1},
        headers=user_headers,
    )
    assert past_resp.status_code == 400

    missing_resp = client.post(
        "/api/events/999999/book",
        json={"tickets": 1},
        headers=user_headers,
    )
    assert missing_resp.status_code == 404

    events = client.get("/api/events").json()
    upcoming_after = next(e for e in events if e["id"] == upcoming["id"])
    assert upcoming_after["seats_available"] == 5


def test_add_seats_admin_only_and_validates_positive_seats(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    user_headers = _register_and_login(client, "user@example.com", "pass123", "user")

    event = _create_event(client, admin_headers, event_code="EVT-SEATS", seats_available=10)

    assert (
        client.post(f"/api/events/{event['id']}/add-seats", json={"seats": 50}).status_code == 401
    )
    assert (
        client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": 50},
            headers=user_headers,
        ).status_code
        == 403
    )

    for bad_seats in [0, -10]:
        bad_resp = client.post(
            f"/api/events/{event['id']}/add-seats",
            json={"seats": bad_seats},
            headers=admin_headers,
        )
        assert bad_resp.status_code in (400, 422)

    ok_resp = client.post(
        f"/api/events/{event['id']}/add-seats",
        json={"seats": 50},
        headers=admin_headers,
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["seats_available"] == 60

    missing_resp = client.post(
        "/api/events/999999/add-seats",
        json={"seats": 10},
        headers=admin_headers,
    )
    assert missing_resp.status_code == 404


def test_get_my_bookings_returns_only_logged_in_users_bookings(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    alice_headers = _register_and_login(client, "alice@example.com", "pass123", "user")
    bob_headers = _register_and_login(client, "bob@example.com", "pass123", "user")

    evt1 = _create_event(client, admin_headers, event_code="EVT-M1", seats_available=20)
    evt2 = _create_event(client, admin_headers, event_code="EVT-M2", seats_available=20)

    assert client.get("/api/bookings/me").status_code == 401

    client.post(f"/api/events/{evt1['id']}/book", json={"tickets": 2}, headers=alice_headers)
    client.post(f"/api/events/{evt2['id']}/book", json={"tickets": 3}, headers=bob_headers)

    alice_resp = client.get("/api/bookings/me", headers=alice_headers)
    assert alice_resp.status_code == 200
    alice_bookings = alice_resp.json()
    assert len(alice_bookings) == 1
    assert alice_bookings[0]["event_id"] == evt1["id"]
    assert alice_bookings[0]["tickets"] == 2

    bob_resp = client.get("/api/bookings/me", headers=bob_headers)
    assert bob_resp.status_code == 200
    bob_bookings = bob_resp.json()
    assert len(bob_bookings) == 1
    assert bob_bookings[0]["event_id"] == evt2["id"]
    assert bob_bookings[0]["tickets"] == 3


def test_cancel_booking_owner_only_restores_seats_and_rejects_repeat_or_started(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    alice_headers = _register_and_login(client, "alice@example.com", "pass123", "user")
    bob_headers = _register_and_login(client, "bob@example.com", "pass123", "user")

    evt = _create_event(client, admin_headers, event_code="EVT-CAN", days_offset=5, seats_available=10)
    booking = client.post(
        f"/api/events/{evt['id']}/book",
        json={"tickets": 4},
        headers=alice_headers,
    ).json()

    # Auth and ownership checks
    assert client.post(f"/api/bookings/{booking['id']}/cancel").status_code == 401
    assert (
        client.post(f"/api/bookings/{booking['id']}/cancel", headers=bob_headers).status_code == 403
    )

    # Owner cancels before event starts
    cancel_resp = client.post(f"/api/bookings/{booking['id']}/cancel", headers=alice_headers)
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"

    # Seats restored
    events = client.get("/api/events").json()
    evt_after = next(e for e in events if e["id"] == evt["id"])
    assert evt_after["seats_available"] == 10

    # Rejects cancelling an already-cancelled booking
    repeat_resp = client.post(f"/api/bookings/{booking['id']}/cancel", headers=alice_headers)
    assert repeat_resp.status_code == 400
    events_again = client.get("/api/events").json()
    evt_again = next(e for e in events_again if e["id"] == evt["id"])
    assert evt_again["seats_available"] == 10

    # Missing booking
    assert client.post("/api/bookings/999999/cancel", headers=alice_headers).status_code == 404

    # Cannot cancel after event has started
    evt2 = _create_event(client, admin_headers, event_code="EVT-STARTED", days_offset=2, seats_available=10)
    booking2 = client.post(
        f"/api/events/{evt2['id']}/book",
        json={"tickets": 2},
        headers=alice_headers,
    ).json()
    client.put(
        f"/api/events/{evt2['id']}",
        json={
            "event_code": evt2["event_code"],
            "name": evt2["name"],
            "venue": evt2["venue"],
            "category": evt2["category"],
            "date_time": _dt_offset(days=-1),
            "ticket_price": evt2["ticket_price"],
            "seats_available": 8,
        },
        headers=admin_headers,
    )
    started_cancel = client.post(f"/api/bookings/{booking2['id']}/cancel", headers=alice_headers)
    assert started_cancel.status_code == 400


def test_booking_audit_strict_integers_utc_offsets_admin_cancel_and_price_snapshot(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    alice_headers = _register_and_login(client, "alice@example.com", "pass123", "user")

    # Event created with +05:30 offset whose UTC instant is 1 hour in the past
    past_ist = (
        (datetime.now(timezone(timedelta(hours=5, minutes=30))) - timedelta(hours=1))
        .replace(microsecond=0)
        .isoformat()
    )
    past_tz_event = client.post(
        "/api/events",
        json={
            "event_code": "EVT-TZ-PAST",
            "name": "Past IST Event",
            "venue": "Mumbai Hall",
            "category": "Music",
            "date_time": past_ist,
            "ticket_price": 50.0,
            "seats_available": 10,
        },
        headers=admin_headers,
    ).json()

    # Must be rejected even though wall-clock string is +05:30 ahead of UTC
    tz_past_resp = client.post(
        f"/api/events/{past_tz_event['id']}/book",
        json={"tickets": 1},
        headers=alice_headers,
    )
    assert tz_past_resp.status_code == 400

    # Upcoming event with strict integer checks on book and add-seats
    evt = _create_event(client, admin_headers, event_code="EVT-STRICT", ticket_price=40.0, seats_available=10)

    for bad_ticket in [1.0, True, "2", 0, -1]:
        bad_book = client.post(
            f"/api/events/{evt['id']}/book",
            json={"tickets": bad_ticket},
            headers=alice_headers,
        )
        assert bad_book.status_code in (400, 422)

    for bad_seat in [1.0, True, "5", 0, -5]:
        bad_add = client.post(
            f"/api/events/{evt['id']}/add-seats",
            json={"seats": bad_seat},
            headers=admin_headers,
        )
        assert bad_add.status_code in (400, 422)

    # First booking at $40
    first_booking = client.post(
        f"/api/events/{evt['id']}/book",
        json={"tickets": 2},
        headers=alice_headers,
    ).json()
    assert first_booking["total_price"] == 80.0

    # Even an admin who did NOT create the booking gets 403 when trying to cancel it
    admin_cancel = client.post(
        f"/api/bookings/{first_booking['id']}/cancel",
        headers=admin_headers,
    )
    assert admin_cancel.status_code == 403

    # Update ticket_price to $75; first booking stays $80, new booking uses $75
    client.put(
        f"/api/events/{evt['id']}",
        json={
            "event_code": evt["event_code"],
            "name": evt["name"],
            "venue": evt["venue"],
            "category": evt["category"],
            "date_time": evt["date_time"],
            "ticket_price": 75.0,
            "seats_available": 8,
        },
        headers=admin_headers,
    )
    second_booking = client.post(
        f"/api/events/{evt['id']}/book",
        json={"tickets": 2},
        headers=alice_headers,
    ).json()
    assert second_booking["total_price"] == 150.0

    my_bookings = client.get("/api/bookings/me", headers=alice_headers).json()
    totals_by_id = {b["id"]: b["total_price"] for b in my_bookings}
    assert totals_by_id[first_booking["id"]] == 80.0
    assert totals_by_id[second_booking["id"]] == 150.0


def test_delete_event_with_existing_bookings_handled_gracefully(tmp_path):
    db_file = tmp_path / "test_fk_delete.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )

    @sa_event.listens_for(engine, "connect")
    def enable_sqlite_fks(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app, raise_server_exceptions=False) as fk_client:
            admin_headers = _register_and_login(fk_client, "admin@example.com", "pass123", "admin")
            user_headers = _register_and_login(fk_client, "alice@example.com", "pass123", "user")

            evt = _create_event(fk_client, admin_headers, event_code="EVT-FK-DEL", seats_available=10)
            book_resp = fk_client.post(
                f"/api/events/{evt['id']}/book",
                json={"tickets": 2},
                headers=user_headers,
            )
            assert book_resp.status_code == 201

            del_resp = fk_client.delete(f"/api/events/{evt['id']}", headers=admin_headers)
            assert del_resp.status_code in (204, 400, 409)
            assert del_resp.status_code != 500
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()
