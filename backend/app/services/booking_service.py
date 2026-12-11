"""Booking creation, lookup, and cancellation business logic."""

from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.models import Booking, Event, User
from app.services.event_service import get_event_or_404, now_naive_utc


def book_tickets(
    db: Session,
    event_id: int,
    tickets: int,
    current_user: User,
) -> Booking:
    """Atomically deduct seats and record a confirmed booking at current ticket price."""
    event = get_event_or_404(db, event_id)
    now = now_naive_utc()

    if event.date_time <= now:
        raise BadRequestError(
            "Cannot book tickets for a past or already-started event"
        )

    # Atomic conditional UPDATE prevents overselling under concurrent requests.
    updated_rows = (
        db.query(Event)
        .filter(
            Event.id == event_id,
            Event.date_time > now,
            Event.seats_available >= tickets,
        )
        .update(
            {Event.seats_available: Event.seats_available - tickets},
            synchronize_session=False,
        )
    )
    if updated_rows == 0:
        db.rollback()
        raise BadRequestError("Not enough seats available")

    booking = Booking(
        user_id=current_user.id,
        event_id=event.id,
        tickets=tickets,
        total_price=round(event.ticket_price * tickets, 2),
        booked_at=now,
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def list_user_bookings(db: Session, user_id: int) -> list[Booking]:
    """Return all bookings belonging to the specified user, newest first."""
    return (
        db.query(Booking)
        .filter(Booking.user_id == user_id)
        .order_by(Booking.booked_at.desc(), Booking.id.desc())
        .all()
    )


def cancel_booking(db: Session, booking_id: int, current_user: User) -> Booking:
    """Cancel a confirmed future booking owned by current_user and restore seats."""
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if booking is None:
        raise NotFoundError("Booking not found")

    if booking.user_id != current_user.id:
        raise ForbiddenError("Not authorized to cancel this booking")

    if booking.status == "cancelled":
        raise BadRequestError("Booking is already cancelled")

    event = get_event_or_404(db, booking.event_id)
    if event.date_time <= now_naive_utc():
        raise BadRequestError("Cannot cancel booking after event has started")

    # Atomic status guard prevents double-restoring seats on concurrent cancellations.
    cancelled_rows = (
        db.query(Booking)
        .filter(Booking.id == booking_id, Booking.status == "confirmed")
        .update({Booking.status: "cancelled"}, synchronize_session=False)
    )
    if cancelled_rows == 0:
        db.rollback()
        raise BadRequestError("Booking is already cancelled")

    db.query(Event).filter(Event.id == booking.event_id).update(
        {Event.seats_available: Event.seats_available + booking.tickets},
        synchronize_session=False,
    )
    db.commit()
    db.expire(booking)
    db.refresh(booking)
    return booking
