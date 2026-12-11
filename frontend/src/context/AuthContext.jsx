import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import {
  apiClient,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../api/client'

const AuthContext = createContext(null)

function decodeJwtPayload(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '=',
    )
    const json = atob(padded)
    const payload = JSON.parse(json)

    if (payload.exp && payload.exp * 1000 <= Date.now()) {
      return null
    }

    return {
      id: payload.sub ?? null,
      email: payload.email ?? '',
      role: payload.role ?? 'user',
    }
  } catch {
    return null
  }
}

function getInitialAuthState() {
  const stored = getStoredToken()
  if (!stored) return { token: null, user: null }

  const user = decodeJwtPayload(stored)
  if (!user) {
    clearStoredToken()
    return { token: null, user: null }
  }
  return { token: stored, user }
}

export function AuthProvider({ children }) {
  const initial = useMemo(() => getInitialAuthState(), [])
  const [token, setToken] = useState(initial.token)
  const [user, setUser] = useState(initial.user)

  const login = useCallback(async ({ email, password }) => {
    const data = await apiClient.post('/auth/login', { email, password })
    const accessToken = data?.access_token
    const decoded = decodeJwtPayload(accessToken)
    if (!accessToken || !decoded) {
      throw new Error('Received an invalid authentication token from server.')
    }
    setStoredToken(accessToken)
    setToken(accessToken)
    setUser(decoded)
    return decoded
  }, [])

  const register = useCallback(
    async ({ email, password, role = 'user' }) => {
      await apiClient.post('/auth/register', { email, password, role })
      return login({ email, password })
    },
    [login],
  )

  const logout = useCallback(() => {
    clearStoredToken()
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      token,
      user,
      role: user?.role ?? null,
      isAuthenticated: Boolean(token && user),
      isAdmin: user?.role === 'admin',
      login,
      register,
      logout,
    }),
    [token, user, login, register, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
