"""Event management, search, and seat-inventory business logic."""

from datetime import datetime, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, NotFoundError
from app.models import Booking, Event
from app.schemas import EventCreate, EventUpdate


def to_naive_utc(dt: datetime) -> datetime:
    """Normalize an aware datetime to naive UTC for consistent SQLite storage."""
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def now_naive_utc() -> datetime:
    """Return the current UTC timestamp without tzinfo."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_event_or_404(db: Session, event_id: int) -> Event:
    """Retrieve an event by ID or raise NotFoundError."""
    event = db.query(Event).filter(Event.id == event_id).first()
    if event is None:
        raise NotFoundError("Event not found")
    return event


def create_event(db: Session, payload: EventCreate) -> Event:
    """Create a new event while enforcing unique event_code."""
    existing = db.query(Event).filter(Event.event_code == payload.event_code).first()
    if existing is not None:
        raise BadRequestError("Event code already exists")

    data = payload.model_dump()
    data["date_time"] = to_naive_utc(data["date_time"])
    event = Event(**data)
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


def list_upcoming_events(db: Session) -> list[Event]:
    """Return all events whose start time is in the future, ordered chronologically."""
    return (
        db.query(Event)
        .filter(Event.date_time >= now_naive_utc())
        .order_by(Event.date_time.asc())
        .all()
    )


def search_events(
    db: Session,
    *,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
) -> list[Event]:
    """Filter events by name, venue, category, date range, and price range."""
    query = db.query(Event)
    if name is not None:
        query = query.filter(Event.name.ilike(f"%{name}%"))
    if venue is not None:
        query = query.filter(Event.venue.ilike(f"%{venue}%"))
    if category is not None:
        query = query.filter(func.lower(Event.category) == category.lower())
    if start_date is not None:
        query = query.filter(Event.date_time >= to_naive_utc(start_date))
    if end_date is not None:
        query = query.filter(Event.date_time <= to_naive_utc(end_date))
    if min_price is not None:
        query = query.filter(Event.ticket_price >= min_price)
    if max_price is not None:
        query = query.filter(Event.ticket_price <= max_price)

    return query.order_by(Event.date_time.asc()).all()


def update_event(db: Session, event_id: int, payload: EventUpdate) -> Event:
    """Update an existing event, rejecting event_code collisions with other events."""
    event = get_event_or_404(db, event_id)

    if payload.event_code != event.event_code:
        duplicate = (
            db.query(Event).filter(Event.event_code == payload.event_code).first()
        )
        if duplicate is not None:
            raise BadRequestError("Event code already exists")

    updates = payload.model_dump()
    updates["date_time"] = to_naive_utc(updates["date_time"])
    for field, value in updates.items():
        setattr(event, field, value)

    db.commit()
    db.refresh(event)
    return event


def delete_event(db: Session, event_id: int) -> None:
    """Delete an event if it has no associated bookings."""
    event = get_event_or_404(db, event_id)
    has_bookings = db.query(Booking.id).filter(Booking.event_id == event_id).first()
    if has_bookings is not None:
        raise BadRequestError("Cannot delete an event with existing bookings")

    db.delete(event)
    db.commit()


def add_seats(db: Session, event_id: int, seats: int) -> Event:
    """Atomically increment an event's available seat count."""
    event = get_event_or_404(db, event_id)
    db.query(Event).filter(Event.id == event_id).update(
        {Event.seats_available: Event.seats_available + seats},
        synchronize_session=False,
    )
    db.commit()
    db.expire(event)
    db.refresh(event)
    return event
