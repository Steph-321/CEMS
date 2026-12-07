// Talks to the ASP.NET API. In development Vite proxies /api to the API (see vite.config.js);
// in production set VITE_API_URL to the deployed API address. It is not a secret.
const baseUrl = import.meta.env.VITE_API_URL || ''
const tokenStorageKey = 'cems-api-token'

/** Fired when the server ends the session (401) or requires a password change (403 with mustChangePassword). App.jsx listens. */
export const sessionEvent = 'cems-session-changed'

export class ApiError extends Error {
  constructor(message, status, details = {}) {
    super(message)
    this.status = status
    this.retryAfterSeconds = details.retryAfterSeconds ?? null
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

async function send(path, init) {
  const token = getApiToken()
  let response
  try {
    response = await fetch(`${baseUrl}/api${path}`, {
      ...init,
      headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
  } catch {
    throw new ApiError('Cannot reach the server. Check that the API is running, then try again.', 0)
  }
  if (response.ok) return response

  const data = await response.json().catch(() => null)
  // A rejected token means the session is over everywhere, not just for this request.
  if (response.status === 401 && token && !path.startsWith('/auth/login')) {
    setApiToken(null)
    window.dispatchEvent(new CustomEvent(sessionEvent, { detail: 'signed-out' }))
  }
  if (response.status === 403 && data?.mustChangePassword) {
    window.dispatchEvent(new CustomEvent(sessionEvent, { detail: 'must-change-password' }))
  }
  const fallback = {
    401: 'Your session has ended. Please sign in again.',
    403: 'You do not have permission to do that.',
    404: 'That record was not found.',
    429: 'Too many requests. Wait a moment, then try again.',
    502: 'The CEMS API could not be reached. Start the system with "npm run dev", then try again.',
    503: 'The CEMS API is unavailable. Check that the API is running, then try again.',
  }[response.status] || `The server could not complete the request (error ${response.status}).`
  throw new ApiError(
    data?.message || firstValidationError(data) || data?.detail || data?.title || fallback,
    response.status,
    { retryAfterSeconds: data?.retryAfterSeconds },
  )
}

/** Calls the API and returns parsed JSON (null for 204). Throws ApiError with a plain-language message. */
export async function apiFetch(path, { method = 'GET', body } = {}) {
  const response = await send(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return null
  return response.json().catch(() => null)
}

export const photoTypes = 'image/jpeg,image/png,image/webp'

/** Uploads one photo (JPG, PNG or WEBP, at most 5 MB) and returns the stored file name to send with a form. */
export async function uploadPhoto(file) {
  if (file.size > 5 * 1024 * 1024) throw new ApiError('Photos can be at most 5 MB.', 400)
  const form = new FormData()
  form.append('file', file)
  const response = await send('/files', { method: 'POST', headers: {}, body: form })
  return (await response.json()).fileName
}

/** Downloads a stored photo with the session token and returns an object URL for an <img> (revoke it when done). */
export async function photoUrl(fileName) {
  const response = await send(`/files/${encodeURIComponent(fileName)}`, { method: 'GET', headers: {} })
  return URL.createObjectURL(await response.blob())
}
