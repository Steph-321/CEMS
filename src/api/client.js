// Talks to the ASP.NET API. In development Vite proxies /api to the API (see vite.config.js);
// in production set VITE_API_URL to the deployed API address. It is not a secret.
const baseUrl = import.meta.env.VITE_API_URL || ''
const tokenStorageKey = 'cems-api-token'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export function getApiToken() {
  try {
    return localStorage.getItem(tokenStorageKey)
  } catch {
    return null
  }
}

export function setApiToken(token) {
  if (token) localStorage.setItem(tokenStorageKey, token)
  else localStorage.removeItem(tokenStorageKey)
}

function firstValidationError(data) {
  const first = data?.errors ? Object.values(data.errors).flat()[0] : null
  return typeof first === 'string' ? first : null
}

/** Calls the API and returns parsed JSON (null for 204). Throws ApiError with a plain-language message. */
export async function apiFetch(path, { method = 'GET', body } = {}) {
  const token = getApiToken()
  let response
  try {
    response = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check that the API is running, then try again.', 0)
  }

  if (response.status === 204) return null
  const data = await response.json().catch(() => null)
  if (response.ok) return data

  const fallback = {
    401: 'Your session has ended. Please sign in again.',
    403: 'You do not have permission to do that.',
    404: 'That record was not found.',
  }[response.status] || `The server could not complete the request (error ${response.status}).`
  throw new ApiError(data?.message || firstValidationError(data) || fallback, response.status)
}
