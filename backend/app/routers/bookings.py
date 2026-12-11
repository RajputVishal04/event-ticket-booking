"""Ticket booking and cancellation HTTP endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import BookingCreate, BookingResponse
from app.security import get_current_user
from app.services import booking_service

router = APIRouter(prefix="/api", tags=["bookings"])


@router.post(
    "/events/{event_id}/book",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def book_tickets(
    event_id: int,
    payload: BookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BookingResponse:
    """Book tickets for an upcoming event as the authenticated user."""
    return booking_service.book_tickets(db, event_id, payload.tickets, current_user)


@router.get("/bookings/me", response_model=list[BookingResponse])
def get_my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[BookingResponse]:
    """List bookings created by the authenticated user."""
    return booking_service.list_user_bookings(db, current_user.id)


@router.post("/bookings/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BookingResponse:
    """Cancel a confirmed future booking owned by the authenticated user."""
    return booking_service.cancel_booking(db, booking_id, current_user)
