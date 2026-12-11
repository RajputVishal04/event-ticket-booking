import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '../api/client'
import { AuthProvider } from '../context/AuthContext'
import EventsPage from '../pages/EventsPage'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    apiClient: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    },
  }
})

function renderEventsPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <EventsPage />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function futureIso(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

describe('EventsPage', () => {
  it('disables Book button for sold-out or past events and enables it for valid upcoming events', async () => {
    apiClient.get.mockResolvedValueOnce([
      {
        id: 1,
        event_code: 'EVT-OK',
        name: 'Upcoming Jazz',
        venue: 'Blue Note',
        category: 'Music',
        date_time: futureIso(5),
        ticket_price: 45,
        seats_available: 12,
      },
      {
        id: 2,
        event_code: 'EVT-SOLD',
        name: 'Sold Out Show',
        venue: 'Arena',
        category: 'Music',
        date_time: futureIso(6),
        ticket_price: 80,
        seats_available: 0,
      },
      {
        id: 3,
        event_code: 'EVT-PAST',
        name: 'Started Conference',
        venue: 'Hall A',
        category: 'Tech',
        date_time: futureIso(-1),
        ticket_price: 120,
        seats_available: 30,
      },
    ])

    renderEventsPage()

    expect(await screen.findByText('Upcoming Jazz')).toBeInTheDocument()

    const bookBtn = screen.getByRole('button', { name: /book tickets/i })
    const soldOutBtn = screen.getByRole('button', { name: /sold out/i })
    const startedBtn = screen.getByRole('button', { name: /event started/i })

    expect(bookBtn).toBeEnabled()
    expect(soldOutBtn).toBeDisabled()
    expect(startedBtn).toBeDisabled()
  })

  it('submits search filters to /events/search, validates price range, and resets to /events', async () => {
    const user = userEvent.setup()
    apiClient.get.mockResolvedValue([])

    renderEventsPage()
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith('/events'))

    // Invalid price range caught client-side
    await user.type(screen.getByLabelText(/min price/i), '200')
    await user.type(screen.getByLabelText(/max price/i), '50')
    await user.click(screen.getByRole('button', { name: /search events/i }))

    expect(
      await screen.findByText(/minimum price cannot exceed maximum price/i),
    ).toBeInTheDocument()
    expect(apiClient.get).toHaveBeenCalledTimes(1)

    // Valid search query
    await user.clear(screen.getByLabelText(/min price/i))
    await user.clear(screen.getByLabelText(/max price/i))
    await user.type(screen.getByLabelText(/event name/i), 'Rock')
    await user.type(screen.getByLabelText(/venue/i), 'Apollo')
    await user.type(screen.getByLabelText(/category/i), 'Music')
    await user.type(screen.getByLabelText(/min price/i), '20')
    await user.type(screen.getByLabelText(/max price/i), '100')
    await user.click(screen.getByRole('button', { name: /search events/i }))

    await waitFor(() =>
      expect(apiClient.get).toHaveBeenCalledWith('/events/search', {
        params: {
          name: 'Rock',
          venue: 'Apollo',
          category: 'Music',
          min_price: '20',
          max_price: '100',
        },
      }),
    )

    // Reset restores unfiltered /events call
    await user.click(screen.getByRole('button', { name: /reset/i }))
    await waitFor(() =>
      expect(apiClient.get).toHaveBeenLastCalledWith('/events'),
    )
  })
})
