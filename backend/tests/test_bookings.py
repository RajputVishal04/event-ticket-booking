from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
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
