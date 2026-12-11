import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '../api/client'
import MyBookingsPage from '../pages/MyBookingsPage'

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

function offsetIso(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

describe('MyBookingsPage', () => {
  it('shows Cancel Booking only for confirmed upcoming bookings and hides it for cancelled or past bookings', async () => {
    const user = userEvent.setup()

    apiClient.get.mockImplementation((path) => {
      if (path === '/bookings/me') {
        return Promise.resolve([
          {
            id: 101,
            user_id: 1,
            event_id: 1,
            tickets: 2,
            total_price: 100,
            booked_at: offsetIso(-1),
            status: 'confirmed',
          },
          {
            id: 102,
            user_id: 1,
            event_id: 2,
            tickets: 1,
            total_price: 60,
            booked_at: offsetIso(-2),
            status: 'cancelled',
          },
          {
            id: 103,
            user_id: 1,
            event_id: 3,
            tickets: 3,
            total_price: 150,
            booked_at: offsetIso(-5),
            status: 'confirmed',
          },
        ])
      }
      if (path === '/events/search') {
        return Promise.resolve([
          {
            id: 1,
            event_code: 'EVT-UP',
            name: 'Future Symphony',
            venue: 'Grand Hall',
            category: 'Music',
            date_time: offsetIso(7),
            ticket_price: 50,
            seats_available: 10,
          },
          {
            id: 2,
            event_code: 'EVT-CANC',
            name: 'Cancelled Comedy',
            venue: 'Club Laugh',
            category: 'Theatre',
            date_time: offsetIso(10),
            ticket_price: 60,
            seats_available: 20,
          },
          {
            id: 3,
            event_code: 'EVT-OLD',
            name: 'Past Tech Expo',
            venue: 'Expo Center',
            category: 'Tech',
            date_time: offsetIso(-2),
            ticket_price: 50,
            seats_available: 5,
          },
        ])
      }
      return Promise.resolve([])
    })

    apiClient.post.mockResolvedValueOnce({
      id: 101,
      user_id: 1,
      event_id: 1,
      tickets: 2,
      total_price: 100,
      booked_at: offsetIso(-1),
      status: 'cancelled',
    })

    render(
      <MemoryRouter>
        <MyBookingsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Future Symphony')).toBeInTheDocument()
    expect(screen.getByText('Cancelled Comedy')).toBeInTheDocument()
    expect(screen.getByText('Past Tech Expo')).toBeInTheDocument()

    // Only 1 Cancel Booking button (for Future Symphony)
    const cancelButtons = screen.getAllByRole('button', {
      name: /cancel booking/i,
    })
    expect(cancelButtons).toHaveLength(1)

    // Clicking Cancel Booking opens confirmation modal and cancels via API
    await user.click(cancelButtons[0])
    expect(
      screen.getByRole('dialog', { name: /cancel booking/i }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /confirm cancel/i }))

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith('/bookings/101/cancel'),
    )
    expect(
      screen.queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument()
  })
})
