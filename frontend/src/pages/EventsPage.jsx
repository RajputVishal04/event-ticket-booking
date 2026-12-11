import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  MapPin,
  RotateCcw,
  Search,
  Ticket,
  Users,
} from 'lucide-react'
import { apiClient } from '../api/client'
import BookingModal from '../components/BookingModal'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatEventDateTime, parseUtcDate } from '../utils/date'
import { formatCurrency } from '../utils/format'

const INITIAL_FILTERS = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
}

function buildSearchParams(filters) {
  const params = {}
  if (filters.name.trim()) params.name = filters.name.trim()
  if (filters.venue.trim()) params.venue = filters.venue.trim()
  if (filters.category.trim()) params.category = filters.category.trim()
  if (filters.startDate) params.start_date = `${filters.startDate}T00:00:00`
  if (filters.endDate) params.end_date = `${filters.endDate}T23:59:59`
  if (filters.minPrice !== '') params.min_price = filters.minPrice
  if (filters.maxPrice !== '') params.max_price = filters.maxPrice
  return params
}

async function queryEvents(appliedFilters) {
  const params = buildSearchParams(appliedFilters)
  const hasFilters = Object.keys(params).length > 0
  const data = hasFilters
    ? await apiClient.get('/events/search', { params })
    : await apiClient.get('/events')
  return Array.isArray(data) ? data : []
}

function EventsLoadingSkeleton() {
  return (
    <div
      aria-label="Loading events"
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-20 rounded bg-slate-200" />
            <div className="h-5 w-16 rounded-full bg-slate-200" />
          </div>
          <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
          <div className="mt-4 space-y-2.5">
            <div className="h-4 w-2/3 rounded bg-slate-100" />
            <div className="h-4 w-1/2 rounded bg-slate-100" />
            <div className="h-4 w-2/5 rounded bg-slate-100" />
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="h-7 w-16 rounded bg-slate-200" />
            <div className="h-9 w-28 rounded-lg bg-slate-200" />
          </div>
        </div>
      ))}
    </div>
  )
}

export default function EventsPage() {
  const { isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [events, setEvents] = useState([])
  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [activeFilters, setActiveFilters] = useState(INITIAL_FILTERS)
  const [refreshTick, setRefreshTick] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [bookingSuccess, setBookingSuccess] = useState('')
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    let cancelled = false

    queryEvents(activeFilters)
      .then((list) => {
        if (cancelled) return
        setEvents(list)
        setError('')
        setNowMs(Date.now())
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
  }, [activeFilters, refreshTick])

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    setBookingSuccess('')

    if (
      filters.minPrice !== '' &&
      filters.maxPrice !== '' &&
      Number(filters.minPrice) > Number(filters.maxPrice)
    ) {
      setError('Minimum price cannot exceed maximum price.')
      return
    }
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      setError('Start date cannot be after end date.')
      return
    }

    setError('')
    setIsLoading(true)
    setActiveFilters({ ...filters })
  }

  const handleReset = () => {
    setBookingSuccess('')
    setError('')
    setIsLoading(true)
    setFilters(INITIAL_FILTERS)
    setActiveFilters(INITIAL_FILTERS)
  }

  const handleBookClick = (event) => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } })
      return
    }
    setBookingSuccess('')
    setSelectedEvent(event)
  }

  const handleBooked = (booking, event) => {
    setSelectedEvent(null)
    const msg = `Booked ${booking.tickets} ticket${booking.tickets > 1 ? 's' : ''} for "${event.name}" (Total: ${formatCurrency(booking.total_price)}).`
    setBookingSuccess(msg)
    showToast({ type: 'success', message: msg })
    setIsLoading(true)
    setRefreshTick((t) => t + 1)
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Upcoming Events
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Explore live concerts, conferences, and shows — reserve your seats in seconds.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        noValidate
        className="mb-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="filter-name"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name}
              onChange={(e) => handleFilterChange('name', e.target.value)}
              placeholder="Search by name..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-venue"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue}
              onChange={(e) => handleFilterChange('venue', e.target.value)}
              placeholder="Any venue..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-category"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Category
            </label>
            <input
              id="filter-category"
              type="text"
              value={filters.category}
              onChange={(e) => handleFilterChange('category', e.target.value)}
              placeholder="e.g. Music, Tech..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="filter-min-price"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Min Price ($)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min={0}
                step="0.01"
                value={filters.minPrice}
                onChange={(e) => handleFilterChange('minPrice', e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="filter-max-price"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Max Price ($)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min={0}
                step="0.01"
                value={filters.maxPrice}
                onChange={(e) => handleFilterChange('maxPrice', e.target.value)}
                placeholder="500"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="filter-start-date"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              From Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filter-end-date"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              To Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 sm:flex-initial"
            >
              <Search className="h-4 w-4" />
              Search Events
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>
      </form>

      {bookingSuccess && (
        <div
          role="status"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{bookingSuccess}</span>
          </div>
          <Link
            to="/my-bookings"
            className="font-semibold text-emerald-700 underline hover:text-emerald-900"
          >
            View My Bookings
          </Link>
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
        <EventsLoadingSkeleton />
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Calendar className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            No matching events found
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Try adjusting your search filters or check back later for new events.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const eventDate = parseUtcDate(event.date_time)
            const hasStarted = eventDate ? eventDate.getTime() <= nowMs : false
            const isSoldOut = event.seats_available <= 0
            const isBookDisabled = hasStarted || isSoldOut

            let buttonLabel = 'Book Tickets'
            if (hasStarted) buttonLabel = 'Event Started'
            else if (isSoldOut) buttonLabel = 'Sold Out'

            return (
              <article
                key={event.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
                      {event.event_code}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {event.category}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-bold text-slate-900">
                    {event.name}
                  </h2>

                  <div className="mt-3 space-y-2 text-sm text-slate-600">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="truncate">{event.venue}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{formatEventDateTime(event.date_time)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 shrink-0 text-slate-400" />
                      <span
                        className={
                          isSoldOut
                            ? 'font-medium text-red-600'
                            : 'font-medium text-slate-700'
                        }
                      >
                        {event.seats_available} seats available
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs text-slate-500">Ticket Price</p>
                    <p className="text-xl font-bold text-slate-900">
                      {formatCurrency(event.ticket_price)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBookDisabled}
                    onClick={() => handleBookClick(event)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    <Ticket className="h-4 w-4" />
                    {buttonLabel}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {selectedEvent && (
        <BookingModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onBooked={handleBooked}
        />
      )}
    </section>
  )
}
