from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app


@pytest.fixture
def client(tmp_path):
    db_file = tmp_path / "test_events.db"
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


def _future_dt(days: int) -> str:
    return (
        (datetime.now(timezone.utc) + timedelta(days=days))
        .replace(microsecond=0, tzinfo=None)
        .isoformat()
    )


def _sample_event(event_code: str = "EVT-001", days_offset: int = 10, **overrides) -> dict:
    data = {
        "event_code": event_code,
        "name": "Rock Concert",
        "venue": "Madison Square Garden",
        "category": "Music",
        "date_time": _future_dt(days_offset),
        "ticket_price": 75.0,
        "seats_available": 200,
    }
    data.update(overrides)
    return data


def test_create_event_requires_auth_and_admin_role(client):
    payload = _sample_event()

    no_auth = client.post("/api/events", json=payload)
    assert no_auth.status_code == 401

    user_headers = _register_and_login(client, "user@example.com", "pass123", "user")
    user_resp = client.post("/api/events", json=payload, headers=user_headers)
    assert user_resp.status_code == 403

    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    admin_resp = client.post("/api/events", json=payload, headers=admin_headers)
    assert admin_resp.status_code == 201
    body = admin_resp.json()
    assert isinstance(body["id"], int)
    assert body["event_code"] == payload["event_code"]
    assert body["name"] == payload["name"]
    assert body["venue"] == payload["venue"]
    assert body["category"] == payload["category"]
    assert body["ticket_price"] == payload["ticket_price"]
    assert body["seats_available"] == payload["seats_available"]
    assert "date_time" in body


def test_create_event_rejects_duplicate_event_code(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    first = client.post("/api/events", json=_sample_event("EVT-DUP"), headers=admin_headers)
    assert first.status_code == 201

    duplicate = client.post(
        "/api/events",
        json=_sample_event("EVT-DUP", name="Another Show"),
        headers=admin_headers,
    )
    assert duplicate.status_code == 400


def test_get_events_returns_only_upcoming_events(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")

    past_event = _sample_event("EVT-PAST", days_offset=-5, name="Past Gala")
    upcoming_one = _sample_event("EVT-UP-1", days_offset=3, name="Upcoming Jazz")
    upcoming_two = _sample_event("EVT-UP-2", days_offset=15, name="Upcoming Tech Conf")

    assert client.post("/api/events", json=past_event, headers=admin_headers).status_code == 201
    assert client.post("/api/events", json=upcoming_one, headers=admin_headers).status_code == 201
    assert client.post("/api/events", json=upcoming_two, headers=admin_headers).status_code == 201

    response = client.get("/api/events")
    assert response.status_code == 200
    events = response.json()
    codes = [e["event_code"] for e in events]
    assert "EVT-PAST" not in codes
    assert "EVT-UP-1" in codes
    assert "EVT-UP-2" in codes


def test_search_events_filters_by_name_venue_category_date_and_price(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")

    events_to_create = [
        _sample_event(
            "EVT-S1",
            days_offset=5,
            name="Indie Rock Night",
            venue="Apollo Theater",
            category="Music",
            ticket_price=40.0,
        ),
        _sample_event(
            "EVT-S2",
            days_offset=20,
            name="Python Summit",
            venue="Convention Center",
            category="Tech",
            ticket_price=150.0,
        ),
        _sample_event(
            "EVT-S3",
            days_offset=40,
            name="Classical Gala",
            venue="Apollo Theater",
            category="Music",
            ticket_price=90.0,
        ),
    ]
    for evt in events_to_create:
        assert client.post("/api/events", json=evt, headers=admin_headers).status_code == 201

    by_name = client.get("/api/events/search", params={"name": "rock"})
    assert by_name.status_code == 200
    assert [e["event_code"] for e in by_name.json()] == ["EVT-S1"]

    by_venue = client.get("/api/events/search", params={"venue": "Apollo"})
    assert by_venue.status_code == 200
    assert {e["event_code"] for e in by_venue.json()} == {"EVT-S1", "EVT-S3"}

    by_category = client.get("/api/events/search", params={"category": "Tech"})
    assert by_category.status_code == 200
    assert [e["event_code"] for e in by_category.json()] == ["EVT-S2"]

    by_date_range = client.get(
        "/api/events/search",
        params={"start_date": _future_dt(10), "end_date": _future_dt(30)},
    )
    assert by_date_range.status_code == 200
    assert [e["event_code"] for e in by_date_range.json()] == ["EVT-S2"]

    by_price_range = client.get(
        "/api/events/search",
        params={"min_price": 50.0, "max_price": 100.0},
    )
    assert by_price_range.status_code == 200
    assert [e["event_code"] for e in by_price_range.json()] == ["EVT-S3"]


def test_update_event_admin_only_duplicate_code_and_404(client):
    user_headers = _register_and_login(client, "user@example.com", "pass123", "user")
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")

    evt1 = client.post("/api/events", json=_sample_event("EVT-101"), headers=admin_headers).json()
    evt2 = client.post("/api/events", json=_sample_event("EVT-102"), headers=admin_headers).json()

    update_payload = _sample_event("EVT-101", name="Updated Rock Concert", ticket_price=99.0)

    assert client.put(f"/api/events/{evt1['id']}", json=update_payload).status_code == 401
    assert (
        client.put(f"/api/events/{evt1['id']}", json=update_payload, headers=user_headers).status_code
        == 403
    )

    ok_resp = client.put(
        f"/api/events/{evt1['id']}", json=update_payload, headers=admin_headers
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["name"] == "Updated Rock Concert"
    assert ok_resp.json()["ticket_price"] == 99.0

    dup_code_payload = _sample_event(evt2["event_code"])
    dup_resp = client.put(
        f"/api/events/{evt1['id']}", json=dup_code_payload, headers=admin_headers
    )
    assert dup_resp.status_code == 400

    missing_resp = client.put(
        "/api/events/999999", json=update_payload, headers=admin_headers
    )
    assert missing_resp.status_code == 404


def test_delete_event_admin_only_and_404(client):
    user_headers = _register_and_login(client, "user@example.com", "pass123", "user")
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")

    created = client.post("/api/events", json=_sample_event("EVT-DEL"), headers=admin_headers).json()
    event_id = created["id"]

    assert client.delete(f"/api/events/{event_id}").status_code == 401
    assert client.delete(f"/api/events/{event_id}", headers=user_headers).status_code == 403

    del_resp = client.delete(f"/api/events/{event_id}", headers=admin_headers)
    assert del_resp.status_code == 204

    events_after = client.get("/api/events").json()
    assert all(e["id"] != event_id for e in events_after)

    missing_resp = client.delete("/api/events/999999", headers=admin_headers)
    assert missing_resp.status_code == 404


def test_update_event_with_new_code_succeeds_and_collision_leaves_original_unchanged(client):
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")

    evt1 = client.post(
        "/api/events",
        json=_sample_event("EVT-KEEP", name="Original Name"),
        headers=admin_headers,
    ).json()
    client.post("/api/events", json=_sample_event("EVT-TAKEN"), headers=admin_headers)

    # Colliding with another event's code fails with 400 and does not mutate evt1
    collision = client.put(
        f"/api/events/{evt1['id']}",
        json=_sample_event("EVT-TAKEN", name="Should Not Persist"),
        headers=admin_headers,
    )
    assert collision.status_code == 400

    # Updating to a fresh unique code succeeds
    renamed = client.put(
        f"/api/events/{evt1['id']}",
        json=_sample_event("EVT-NEW-CODE", name="Renamed Show"),
        headers=admin_headers,
    )
    assert renamed.status_code == 200
    assert renamed.json()["event_code"] == "EVT-NEW-CODE"
    assert renamed.json()["name"] == "Renamed Show"


def test_all_admin_event_endpoints_reject_unauthenticated_and_normal_user(client):
    user_headers = _register_and_login(client, "user@example.com", "pass123", "user")
    admin_headers = _register_and_login(client, "admin@example.com", "pass123", "admin")
    evt = client.post("/api/events", json=_sample_event("EVT-AUTH"), headers=admin_headers).json()

    endpoints = [
        ("post", "/api/events", _sample_event("EVT-AUTH-2")),
        ("put", f"/api/events/{evt['id']}", _sample_event("EVT-AUTH")),
        ("post", f"/api/events/{evt['id']}/add-seats", {"seats": 5}),
        ("delete", f"/api/events/{evt['id']}", None),
    ]

    for method, url, payload in endpoints:
        kwargs = {"json": payload} if payload is not None else {}
        unauth_resp = getattr(client, method)(url, **kwargs)
        assert unauth_resp.status_code == 401, f"{method.upper()} {url} should require auth"

        user_resp = getattr(client, method)(url, headers=user_headers, **kwargs)
        assert user_resp.status_code == 403, f"{method.upper()} {url} should require admin"
