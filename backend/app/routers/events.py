"""Event management and search HTTP endpoints."""

from datetime import datetime

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import AddSeatsRequest, EventCreate, EventResponse, EventUpdate
from app.security import require_admin
from app.services import event_service

router = APIRouter(prefix="/api/events", tags=["events"])


@router.post("", response_model=EventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> EventResponse:
    """Create a new event (admin only)."""
    return event_service.create_event(db, payload)


@router.get("", response_model=list[EventResponse])
def list_upcoming_events(db: Session = Depends(get_db)) -> list[EventResponse]:
    """List upcoming events ordered by date and time."""
    return event_service.list_upcoming_events(db)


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
) -> list[EventResponse]:
    """Search and filter events by name, venue, category, date range, and price."""
    return event_service.search_events(
        db,
        name=name,
        venue=venue,
        category=category,
        start_date=start_date,
        end_date=end_date,
        min_price=min_price,
        max_price=max_price,
    )


@router.put("/{event_id}", response_model=EventResponse)
def update_event(
    event_id: int,
    payload: EventUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> EventResponse:
    """Update an existing event (admin only)."""
    return event_service.update_event(db, event_id, payload)


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> None:
    """Delete an event without existing bookings (admin only)."""
    event_service.delete_event(db, event_id)


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(
    event_id: int,
    payload: AddSeatsRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
) -> EventResponse:
    """Increase available seat inventory for an event (admin only)."""
    return event_service.add_seats(db, event_id, payload.seats)
