import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  PlusCircle,
  Trash2,
} from 'lucide-react'
import { apiClient } from '../api/client'
import EventFormModal from '../components/EventFormModal'
import { useAuth } from '../context/AuthContext'
import { formatEventDateTime } from '../utils/date'

function EventRowActions({
  event,
  activeAction,
  seatsInput,
  onSeatsInputChange,
  onOpenEdit,
  onStartAddSeats,
  onSubmitAddSeats,
  onStartDelete,
  onConfirmDelete,
  onCancelInline,
  isMutating,
}) {
  if (activeAction?.eventId === event.id && activeAction.type === 'seats') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmitAddSeats(event)
        }}
        className="flex flex-wrap items-center justify-end gap-1.5"
      >
        <input
          type="number"
          min={1}
          step={1}
          required
          aria-label={`Seats to add for ${event.name}`}
          value={seatsInput}
          onChange={(e) => onSeatsInputChange(e.target.value)}
          placeholder="Qty"
          className="w-20 rounded-md border border-slate-300 px-2 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={isMutating}
          className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {isMutating ? 'Adding...' : 'Add'}
        </button>
        <button
          type="button"
          disabled={isMutating}
          onClick={onCancelInline}
          className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Cancel
        </button>
      </form>
    )
  }

  if (activeAction?.eventId === event.id && activeAction.type === 'delete') {
    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={isMutating}
          onClick={() => onConfirmDelete(event)}
          className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
        >
          {isMutating ? 'Deleting...' : 'Confirm Delete'}
        </button>
        <button
          type="button"
          disabled={isMutating}
          onClick={onCancelInline}
          className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => onOpenEdit(event)}
        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit
      </button>
      <button
        type="button"
        onClick={() => onStartAddSeats(event)}
        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
      >
        <PlusCircle className="h-3.5 w-3.5" />
        + Add Seats
      </button>
      <button
        type="button"
        onClick={() => onStartDelete(event)}
        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </button>
    </div>
  )
}

export default function AdminPage() {
  const { isAdmin } = useAuth()

  const [events, setEvents] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [modalEvent, setModalEvent] = useState(undefined) // undefined=closed, null=create, object=edit
  const [activeAction, setActiveAction] = useState(null) // { eventId, type: 'seats' | 'delete' }
  const [seatsInput, setSeatsInput] = useState('25')
  const [isMutating, setIsMutating] = useState(false)

  useEffect(() => {
    if (!isAdmin) return
    let cancelled = false

    apiClient
      .get('/events/search')
      .then((data) => {
        if (cancelled) return
        setEvents(Array.isArray(data) ? data : [])
        setError('')
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message || 'Failed to load events.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isAdmin])

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  const handleSaved = (savedEvent, isEditing) => {
    setModalEvent(undefined)
    setError('')
    setEvents((prev) => {
      const next = isEditing
        ? prev.map((item) => (item.id === savedEvent.id ? savedEvent : item))
        : [...prev, savedEvent]
      return next.sort(
        (a, b) => new Date(a.date_time).getTime() - new Date(b.date_time).getTime(),
      )
    })
    setSuccessMessage(
      isEditing
        ? `Updated "${savedEvent.name}" (${savedEvent.event_code}).`
        : `Created event "${savedEvent.name}" (${savedEvent.event_code}).`,
    )
  }

  const handleSubmitAddSeats = async (event) => {
    const seats = Number(seatsInput)
    if (!Number.isInteger(seats) || seats <= 0) {
      setError('Please enter a positive whole number of seats to add.')
      return
    }

    setError('')
    setSuccessMessage('')
    setIsMutating(true)
    try {
      const updated = await apiClient.post(`/events/${event.id}/add-seats`, { seats })
      setEvents((prev) =>
        prev.map((item) => (item.id === event.id ? updated : item)),
      )
      setActiveAction(null)
      setSuccessMessage(
        `Added ${seats} seat${seats > 1 ? 's' : ''} to "${event.name}" (Total available: ${updated.seats_available}).`,
      )
    } catch (err) {
      setError(err.message || 'Failed to add seats.')
    } finally {
      setIsMutating(false)
    }
  }

  const handleConfirmDelete = async (event) => {
    setError('')
    setSuccessMessage('')
    setIsMutating(true)
    try {
      await apiClient.delete(`/events/${event.id}`)
      setEvents((prev) => prev.filter((item) => item.id !== event.id))
      setActiveAction(null)
      setSuccessMessage(`Deleted event "${event.name}" (${event.event_code}).`)
    } catch (err) {
      setError(err.message || 'Failed to delete event.')
    } finally {
      setIsMutating(false)
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Admin Event Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, edit, delete, and replenish seats across all events.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError('')
            setSuccessMessage('')
            setModalEvent(null)
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create New Event
        </button>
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
          <p className="text-sm font-medium">Loading events...</p>
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Calendar className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            No events created yet
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Get started by creating your first event.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5">Code</th>
                    <th className="px-4 py-3.5">Event</th>
                    <th className="px-4 py-3.5">Venue</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Date &amp; Time</th>
                    <th className="px-4 py-3.5">Price</th>
                    <th className="px-4 py-3.5">Seats</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {events.map((event) => (
                    <tr key={event.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-600">
                        {event.event_code}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {event.name}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{event.venue}</td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                          {event.category}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-600">
                        {formatEventDateTime(event.date_time)}
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900">
                        ${event.ticket_price.toFixed(2)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {event.seats_available}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <EventRowActions
                          event={event}
                          activeAction={activeAction}
                          seatsInput={seatsInput}
                          onSeatsInputChange={setSeatsInput}
                          onOpenEdit={(evt) => {
                            setError('')
                            setSuccessMessage('')
                            setModalEvent(evt)
                          }}
                          onStartAddSeats={(evt) => {
                            setError('')
                            setSuccessMessage('')
                            setSeatsInput('25')
                            setActiveAction({ eventId: evt.id, type: 'seats' })
                          }}
                          onSubmitAddSeats={handleSubmitAddSeats}
                          onStartDelete={(evt) => {
                            setError('')
                            setSuccessMessage('')
                            setActiveAction({ eventId: evt.id, type: 'delete' })
                          }}
                          onConfirmDelete={handleConfirmDelete}
                          onCancelInline={() => setActiveAction(null)}
                          isMutating={isMutating}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="space-y-4 md:hidden">
            {events.map((event) => (
              <article
                key={event.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
                    {event.event_code}
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    {event.category}
                  </span>
                </div>

                <h2 className="mt-2 text-base font-bold text-slate-900">{event.name}</h2>
                <p className="mt-1 text-sm text-slate-600">{event.venue}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatEventDateTime(event.date_time)}
                </p>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                  <span className="font-semibold text-slate-900">
                    ${event.ticket_price.toFixed(2)}
                  </span>
                  <span className="text-slate-600">
                    {event.seats_available} seats available
                  </span>
                </div>

                <div className="mt-3 flex justify-end border-t border-slate-100 pt-3">
                  <EventRowActions
                    event={event}
                    activeAction={activeAction}
                    seatsInput={seatsInput}
                    onSeatsInputChange={setSeatsInput}
                    onOpenEdit={(evt) => {
                      setError('')
                      setSuccessMessage('')
                      setModalEvent(evt)
                    }}
                    onStartAddSeats={(evt) => {
                      setError('')
                      setSuccessMessage('')
                      setSeatsInput('25')
                      setActiveAction({ eventId: evt.id, type: 'seats' })
                    }}
                    onSubmitAddSeats={handleSubmitAddSeats}
                    onStartDelete={(evt) => {
                      setError('')
                      setSuccessMessage('')
                      setActiveAction({ eventId: evt.id, type: 'delete' })
                    }}
                    onConfirmDelete={handleConfirmDelete}
                    onCancelInline={() => setActiveAction(null)}
                    isMutating={isMutating}
                  />
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {modalEvent !== undefined && (
        <EventFormModal
          event={modalEvent}
          onClose={() => setModalEvent(undefined)}
          onSaved={handleSaved}
        />
      )}
    </section>
  )
}
