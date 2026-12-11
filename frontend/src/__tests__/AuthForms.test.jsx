import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '../api/client'
import { AuthProvider } from '../context/AuthContext'
import LoginPage from '../pages/LoginPage'
import RegisterPage from '../pages/RegisterPage'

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

function makeFakeJwt(payload) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = btoa(JSON.stringify(payload))
  return `${header}.${body}.signature`
}

describe('LoginPage & RegisterPage validation', () => {
  it('validates email and password on LoginPage before calling the API', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/email address/i), 'invalid-email')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(
      await screen.findByText(/please enter a valid email address/i),
    ).toBeInTheDocument()
    expect(apiClient.post).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText(/email address/i))
    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText(/password is required/i)).toBeInTheDocument()
    expect(apiClient.post).not.toHaveBeenCalled()

    apiClient.post.mockResolvedValueOnce({
      access_token: makeFakeJwt({
        sub: '1',
        email: 'alice@example.com',
        role: 'user',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    })

    await user.type(screen.getByLabelText(/password/i), 'secret123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenCalledWith('/auth/login', {
        email: 'alice@example.com',
        password: 'secret123',
      }),
    )
  })

  it('validates email and minimum password length on RegisterPage', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText(/email address/i), 'not-an-email')
    await user.type(screen.getByLabelText(/password/i), '123456')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(
      await screen.findByText(/please enter a valid email address/i),
    ).toBeInTheDocument()
    expect(apiClient.post).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText(/email address/i))
    await user.type(screen.getByLabelText(/email address/i), 'admin@example.com')
    await user.clear(screen.getByLabelText(/password/i))
    await user.type(screen.getByLabelText(/password/i), '123')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(
      await screen.findByText(/password must be at least 6 characters/i),
    ).toBeInTheDocument()
    expect(apiClient.post).not.toHaveBeenCalled()

    apiClient.post
      .mockResolvedValueOnce({ id: 2, email: 'admin@example.com', role: 'admin' })
      .mockResolvedValueOnce({
        access_token: makeFakeJwt({
          sub: '2',
          email: 'admin@example.com',
          role: 'admin',
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      })

    await user.clear(screen.getByLabelText(/password/i))
    await user.type(screen.getByLabelText(/password/i), 'strongpass')
    await user.selectOptions(screen.getByLabelText(/account role/i), 'admin')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() =>
      expect(apiClient.post).toHaveBeenNthCalledWith(1, '/auth/register', {
        email: 'admin@example.com',
        password: 'strongpass',
        role: 'admin',
      }),
    )
  })
})
