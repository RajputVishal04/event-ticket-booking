import { useState } from 'react'
import { AlertCircle, Calendar, Loader2, MapPin, Minus, Plus, Ticket, X } from 'lucide-react'
import { apiClient } from '../api/client'
import { formatEventDateTime } from '../utils/date'
import { formatCurrency } from '../utils/format'

export default function BookingModal({ event, onClose, onBooked }) {
  const [tickets, setTickets] = useState(1)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const maxSeats = Math.max(1, event.seats_available)
  const parsedTickets = Number.isInteger(Number(tickets)) ? Number(tickets) : 0
  const isValidCount = parsedTickets >= 1 && parsedTickets <= event.seats_available
  const totalPrice = isValidCount
    ? formatCurrency(parsedTickets * event.ticket_price)
    : formatCurrency(0)

  const handleCountChange = (nextValue) => {
    setError('')
    if (nextValue === '') {
      setTickets('')
      return
    }
    const num = Number(nextValue)
    if (!Number.isFinite(num)) return
    setTickets(Math.trunc(num))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!isValidCount) {
      setError(`Please select a whole number between 1 and ${event.seats_available}.`)
      return
    }

    setError('')
    setIsSubmitting(true)
    try {
      const booking = await apiClient.post(`/events/${event.id}/book`, {
        tickets: parsedTickets,
      })
      onBooked(booking, event)
    } catch (err) {
      setError(err.message || 'Unable to complete booking. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
              {event.event_code}
            </span>
            <h2
              id="booking-modal-title"
              className="mt-1.5 text-xl font-bold text-slate-900"
            >
              {event.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <span>{event.venue}</span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
            <span>{formatEventDateTime(event.date_time)}</span>
          </div>
          <div className="flex items-center justify-between pt-1 text-xs font-medium text-slate-700">
            <span>Ticket price: {formatCurrency(event.ticket_price)}</span>
            <span>{event.seats_available} seats left</span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="ticket-count"
              className="mb-2 block text-sm font-medium text-slate-700"
            >
              Number of tickets
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleCountChange(Math.max(1, (parsedTickets || 1) - 1))
                }
                disabled={parsedTickets <= 1 || isSubmitting}
                aria-label="Decrease tickets"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Minus className="h-4 w-4" />
              </button>
              <input
                id="ticket-count"
                type="number"
                min={1}
                max={maxSeats}
                step={1}
                required
                value={tickets}
                onChange={(e) => handleCountChange(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 text-center text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  handleCountChange(
                    Math.min(event.seats_available, (parsedTickets || 0) + 1),
                  )
                }
                disabled={parsedTickets >= event.seats_available || isSubmitting}
                aria-label="Increase tickets"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3">
            <span className="text-sm font-medium text-slate-700">Total Price</span>
            <span className="text-xl font-bold text-indigo-700">{totalPrice}</span>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isValidCount}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Booking...
                </>
              ) : (
                <>
                  <Ticket className="h-4 w-4" />
                  Confirm Booking
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
