import { useState } from 'react'
import { AlertCircle, Loader2, Save, X } from 'lucide-react'
import { apiClient } from '../api/client'
import { toLocalDateTimeInput } from '../utils/date'

const CATEGORY_SUGGESTIONS = ['Concert', 'Conference', 'Sports', 'Theatre', 'Music', 'Tech']

function buildInitialForm(event) {
  if (!event) {
    return {
      event_code: '',
      name: '',
      venue: '',
      category: '',
      date_time: '',
      ticket_price: '',
      seats_available: '',
    }
  }
  return {
    event_code: event.event_code ?? '',
    name: event.name ?? '',
    venue: event.venue ?? '',
    category: event.category ?? '',
    date_time: toLocalDateTimeInput(event.date_time),
    ticket_price: String(event.ticket_price ?? ''),
    seats_available: String(event.seats_available ?? ''),
  }
}

export default function EventFormModal({ event = null, onClose, onSaved }) {
  const isEditing = Boolean(event)
  const [form, setForm] = useState(() => buildInitialForm(event))
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const ticketPrice = Number(form.ticket_price)
    const seatsAvailable = Number(form.seats_available)

    if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
      setError('Ticket price must be 0 or greater.')
      return
    }
    if (!Number.isInteger(seatsAvailable) || seatsAvailable < 0) {
      setError('Seats available must be a whole number (0 or greater).')
      return
    }

    const parsedDate = new Date(form.date_time)
    if (!form.date_time || Number.isNaN(parsedDate.getTime())) {
      setError('Please enter a valid date and time.')
      return
    }

    const payload = {
      event_code: form.event_code.trim(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category.trim(),
      date_time: parsedDate.toISOString(),
      ticket_price: ticketPrice,
      seats_available: seatsAvailable,
    }

    setIsSubmitting(true)
    try {
      const saved = isEditing
        ? await apiClient.put(`/events/${event.id}`, payload)
        : await apiClient.post('/events', payload)
      onSaved(saved, isEditing)
    } catch (err) {
      setError(err.message || 'Failed to save event.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4">
          <h2 id="event-modal-title" className="text-xl font-bold text-slate-900">
            {isEditing ? 'Edit Event' : 'Create New Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close event modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-code"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Event Code
              </label>
              <input
                id="event-code"
                type="text"
                required
                value={form.event_code}
                onChange={(e) => handleChange('event_code', e.target.value)}
                placeholder="EVT-101"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="event-category"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Category
              </label>
              <input
                id="event-category"
                list="event-categories"
                type="text"
                required
                value={form.category}
                onChange={(e) => handleChange('category', e.target.value)}
                placeholder="Concert, Conference..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              <datalist id="event-categories">
                {CATEGORY_SUGGESTIONS.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label
              htmlFor="event-name"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Event Name
            </label>
            <input
              id="event-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Summer Rock Festival"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="event-venue"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Venue
            </label>
            <input
              id="event-venue"
              type="text"
              required
              value={form.venue}
              onChange={(e) => handleChange('venue', e.target.value)}
              placeholder="Madison Square Garden"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="event-datetime"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Date &amp; Time
            </label>
            <input
              id="event-datetime"
              type="datetime-local"
              required
              value={form.date_time}
              onChange={(e) => handleChange('date_time', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="event-price"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Ticket Price ($)
              </label>
              <input
                id="event-price"
                type="number"
                min={0}
                step="0.01"
                required
                value={form.ticket_price}
                onChange={(e) => handleChange('ticket_price', e.target.value)}
                placeholder="49.99"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="event-seats"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Seats Available
              </label>
              <input
                id="event-seats"
                type="number"
                min={0}
                step={1}
                required
                value={form.seats_available}
                onChange={(e) => handleChange('seats_available', e.target.value)}
                placeholder="200"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  {isEditing ? 'Update Event' : 'Create Event'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
