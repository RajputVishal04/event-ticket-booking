from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Booking, Event, User
from app.schemas import AddSeatsRequest, EventCreate, EventResponse, EventUpdate
from app.security import require_admin

router = APIRouter(prefix="/api/events", tags=["events"])


def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def now_naive_utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_event_or_404(db: Session, event_id: int) -> Event:
    event = db.query(Event).filter(Event.id == event_id).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Event not found",
        )
    return event


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    existing = db.query(Event).filter(Event.event_code == payload.event_code).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Event code already exists",
        )

    data = payload.model_dump()
    data["date_time"] = _to_naive_utc(data["date_time"])
    event = Event(**data)
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.get("", response_model=list[EventResponse])
def list_upcoming_events(db: Session = Depends(get_db)):
    return (
        db.query(Event)
        .filter(Event.date_time >= now_naive_utc())
        .order_by(Event.date_time.asc())
        .all()
    )


@router.get("/search", response_model=list[EventResponse])
def search_events(
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    min_price: float | None = None,
    max_price: float | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(Event)
    if name is not None:
        query = query.filter(Event.name.ilike(f"%{name}%"))
    if venue is not None:
        query = query.filter(Event.venue.ilike(f"%{venue}%"))
    if category is not None:
        query = query.filter(func.lower(Event.category) == category.lower())
    if start_date is not None:
        query = query.filter(Event.date_time >= _to_naive_utc(start_date))
    if end_date is not None:
        query = query.filter(Event.date_time <= _to_naive_utc(end_date))
    if min_price is not None:
        query = query.filter(Event.ticket_price >= min_price)
    if max_price is not None:
        query = query.filter(Event.ticket_price <= max_price)

    return query.order_by(Event.date_time.asc()).all()


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: int,
    payload: EventUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    event = get_event_or_404(db, event_id)

    if payload.event_code != event.event_code:
        duplicate = db.query(Event).filter(Event.event_code == payload.event_code).first()
        if duplicate is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Event code already exists",
            )

    updates = payload.model_dump()
    updates["date_time"] = _to_naive_utc(updates["date_time"])
    for field, value in updates.items():
        setattr(event, field, value)

    db.commit()
    db.refresh(event)
    return event


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    event = get_event_or_404(db, event_id)
    has_bookings = db.query(Booking.id).filter(Booking.event_id == event_id).first()
    if has_bookings is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete an event with existing bookings",
        )
    db.delete(event)
    db.commit()


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(
    event_id: int,
    payload: AddSeatsRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    event = get_event_or_404(db, event_id)
    event.seats_available += payload.seats
    db.commit()
    db.refresh(event)
    return event
