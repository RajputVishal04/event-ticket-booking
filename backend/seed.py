"""Idempotent database seed script for local evaluation and demos."""

from datetime import datetime, timedelta, timezone

from app.database import Base, SessionLocal, engine
from app.models import Event, User
from app.security import hash_password


def _utc_offset(days: int, hours: int = 18) -> datetime:
    base = (datetime.now(timezone.utc) + timedelta(days=days)).replace(
        hour=hours,
        minute=0,
        second=0,
        microsecond=0,
        tzinfo=None,
    )
    return base


DEMO_USERS = [
    {"email": "admin@example.com", "password": "Admin@123", "role": "admin"},
    {"email": "user@example.com", "password": "User@123", "role": "user"},
]


def _build_demo_events() -> list[dict]:
    return [
        {
            "event_code": "EVT-CONCERT-01",
            "name": "Midnight Synthwave Live",
            "venue": "Madison Square Garden, New York",
            "category": "Concert",
            "date_time": _utc_offset(days=7, hours=20),
            "ticket_price": 79.50,
            "seats_available": 120,
        },
        {
            "event_code": "EVT-CONF-01",
            "name": "Cloud & AI Engineering Summit",
            "venue": "Moscone Center, San Francisco",
            "category": "Conference",
            "date_time": _utc_offset(days=14, hours=9),
            "ticket_price": 249.00,
            "seats_available": 85,
        },
        {
            "event_code": "EVT-SPORTS-01",
            "name": "Premier City Derby Finals",
            "venue": "Wembley Stadium, London",
            "category": "Sports",
            "date_time": _utc_offset(days=21, hours=17),
            "ticket_price": 115.00,
            "seats_available": 250,
        },
        {
            "event_code": "EVT-THEATRE-01",
            "name": "The Phantom Encore",
            "venue": "Royal Opera House, London",
            "category": "Theatre",
            "date_time": _utc_offset(days=28, hours=19),
            "ticket_price": 95.00,
            "seats_available": 42,
        },
        {
            "event_code": "EVT-SOLDOUT-01",
            "name": "Acoustic Legends Unplugged",
            "venue": "Apollo Theater, New York",
            "category": "Concert",
            "date_time": _utc_offset(days=10, hours=21),
            "ticket_price": 135.00,
            "seats_available": 0,
        },
        {
            "event_code": "EVT-PAST-01",
            "name": "Annual Jazz Retrospective",
            "venue": "Symphony Hall, Boston",
            "category": "Concert",
            "date_time": _utc_offset(days=-5, hours=19),
            "ticket_price": 65.00,
            "seats_available": 30,
        },
    ]


def seed() -> None:
    """Create tables if missing and insert demo users and events idempotently."""
    Base.metadata.create_all(bind=engine)
    created_users = 0
    created_events = 0

    with SessionLocal() as db:
        for user_data in DEMO_USERS:
            existing_user = (
                db.query(User).filter(User.email == user_data["email"]).first()
            )
            if existing_user is None:
                db.add(
                    User(
                        email=user_data["email"],
                        hashed_password=hash_password(user_data["password"]),
                        role=user_data["role"],
                    )
                )
                created_users += 1

        for event_data in _build_demo_events():
            existing_event = (
                db.query(Event)
                .filter(Event.event_code == event_data["event_code"])
                .first()
            )
            if existing_event is None:
                db.add(Event(**event_data))
                created_events += 1

        db.commit()

    print(
        f"Seed complete: {created_users} user(s) created, {created_events} event(s) created."
    )


if __name__ == "__main__":
    seed()
