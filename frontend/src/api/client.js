const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api'

const TOKEN_STORAGE_KEY = 'etb_access_token'

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY)
}

export function setStoredToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token)
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY)
}

function extractErrorMessage(data, fallbackMessage) {
  if (!data) return fallbackMessage
  if (typeof data.detail === 'string') return data.detail
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => {
        if (typeof item === 'string') return item
        const field = Array.isArray(item.loc)
          ? item.loc[item.loc.length - 1]
          : null
        return field && item.msg ? `${field}: ${item.msg}` : item.msg || ''
      })
      .filter(Boolean)
      .join(', ')
  }
  if (typeof data.message === 'string') return data.message
  return fallbackMessage
}

function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = new URL(`${API_BASE_URL}${normalizedPath}`)
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value))
      }
    })
  }
  return url.toString()
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, params, headers: customHeaders = {} } = options
  const token = getStoredToken()

  const headers = { ...customHeaders }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let requestBody = body
  if (body !== undefined && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    requestBody = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers,
      body: requestBody,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the server. Please check that the backend is running.',
      0,
    )
  }

  const contentType = response.headers.get('content-type') || ''
  let data = null
  if (response.status !== 204 && contentType.includes('application/json')) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const message = extractErrorMessage(
      data,
      `Request failed with status ${response.status}`,
    )
    throw new ApiError(message, response.status, data)
  }

  return data
}

export const apiClient = {
  get: (path, options = {}) =>
    apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) =>
    apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) =>
    apiRequest(path, { ...options, method: 'PUT', body }),
  delete: (path, options = {}) =>
    apiRequest(path, { ...options, method: 'DELETE' }),
}
