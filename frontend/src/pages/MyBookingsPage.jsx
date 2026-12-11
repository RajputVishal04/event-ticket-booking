import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Ticket,
  XCircle,
} from 'lucide-react'
import { apiClient } from '../api/client'
import { formatEventDateTime, parseUtcDate } from '../utils/date'

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([])
  const [eventsById, setEventsById] = useState({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [confirmingId, setConfirmingId] = useState(null)
  const [cancellingId, setCancellingId] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    let cancelled = false

    Promise.all([apiClient.get('/bookings/me'), apiClient.get('/events/search')])
      .then(([bookingsData, eventsData]) => {
        if (cancelled) return
        const bookingList = Array.isArray(bookingsData) ? bookingsData : []
        const eventList = Array.isArray(eventsData) ? eventsData : []
        const map = {}
        eventList.forEach((evt) => {
          map[evt.id] = evt
        })
        setBookings(bookingList)
        setEventsById(map)
        setError('')
        setNowMs(Date.now())
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message || 'Failed to load your bookings.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const handleConfirmCancel = async (booking) => {
    setError('')
    setSuccessMessage('')
    setCancellingId(booking.id)

    try {
      const updated = await apiClient.post(`/bookings/${booking.id}/cancel`)
      setBookings((prev) =>
        prev.map((item) => (item.id === booking.id ? { ...item, ...updated } : item)),
      )
      setConfirmingId(null)
      const evtName =
        booking.event?.name || eventsById[booking.event_id]?.name || `Booking #${booking.id}`
      setSuccessMessage(
        `Cancelled ${booking.tickets} ticket${booking.tickets > 1 ? 's' : ''} for "${evtName}".`,
      )
      setNowMs(Date.now())
    } catch (err) {
      setError(err.message || 'Failed to cancel booking.')
      setConfirmingId(null)
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            View your ticket reservations and manage upcoming bookings.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
        >
          <Calendar className="h-4 w-4" />
          Browse Events
        </Link>
      </div>

      {successMessage && (
        <div
          role="status"
          className="mb-6 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          <p className="text-sm font-medium">Loading your bookings...</p>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            No bookings yet
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            You haven&apos;t reserved any event tickets yet.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            Explore Upcoming Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const event = booking.event || eventsById[booking.event_id]
            const eventDate = parseUtcDate(event?.date_time)
            const isConfirmed = booking.status === 'confirmed'
            const hasStarted = eventDate ? eventDate.getTime() <= nowMs : true
            const canCancel = isConfirmed && !hasStarted
            const isConfirming = confirmingId === booking.id
            const isCancelling = cancellingId === booking.id

            return (
              <article
                key={booking.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      {event?.event_code && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
                          {event.event_code}
                        </span>
                      )}
                      <span
                        className={
                          isConfirmed
                            ? 'inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20 ring-inset'
                            : 'inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-600/20 ring-inset'
                        }
                      >
                        {isConfirmed ? 'Confirmed' : 'Cancelled'}
                      </span>
                    </div>

                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {event?.name || `Event #${booking.event_id}`}
                    </h2>

                    <div className="mt-2.5 grid grid-cols-1 gap-2 text-sm text-slate-600 sm:grid-cols-2">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className="truncate">{event?.venue || 'Venue unavailable'}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>
                          Event: {event?.date_time ? formatEventDateTime(event.date_time) : 'Unavailable'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Ticket className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>
                          {booking.tickets} ticket{booking.tickets > 1 ? 's' : ''} booked
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>Booked: {formatEventDateTime(booking.booked_at)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-3 sm:items-end sm:border-t-0 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="text-xs text-slate-500">Total Paid</p>
                      <p className="text-xl font-bold text-slate-900">
                        ${booking.total_price.toFixed(2)}
                      </p>
                    </div>

                    {canCancel && (
                      isConfirming ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => handleConfirmCancel(booking)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-60"
                          >
                            {isCancelling ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Cancelling...
                              </>
                            ) : (
                              'Confirm Cancel'
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => setConfirmingId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSuccessMessage('')
                            setError('')
                            setConfirmingId(booking.id)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100"
                        >
                          <XCircle className="h-4 w-4" />
                          Cancel Booking
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
