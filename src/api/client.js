// Talks to the ASP.NET API. In development Vite proxies /api to the API (see vite.config.js);
// in production set VITE_API_URL to the deployed API address. It is not a secret.
const baseUrl = import.meta.env.VITE_API_URL || ''
// shortcut: free ngrok answers browser requests with a warning page unless this header is sent; drop it when the API moves to Azure.
const tunnelHeaders = { 'ngrok-skip-browser-warning': '1' }

/** Fired when the server ends the session (401) or requires a password change (403 with mustChangePassword). App.jsx listens. */
export const sessionEvent = 'cems-session-changed'

export class ApiError extends Error {
  constructor(message, status, details = {}) {
    super(message)
    this.status = status
    this.retryAfterSeconds = details.retryAfterSeconds ?? null
  }
}

function firstValidationError(data) {
  const first = data?.errors ? Object.values(data.errors).flat()[0] : null
  return typeof first === 'string' ? first : null
}

// The login token lives in an HttpOnly cookie set by the API. This code never sees it and never stores it;
// the browser attaches the cookie to API requests by itself ("credentials").
async function send(path, init) {
  let response
  try {
    response = await fetch(`${baseUrl}/api${path}`, { ...init, headers: { ...tunnelHeaders, ...init.headers }, credentials: 'include' })
  } catch {
    throw new ApiError('Cannot reach the server. Check that the API is running, then try again.', 0)
  }
  if (response.ok) return response

  const data = await response.json().catch(() => null)
  // The server ended the session (expired, signed out elsewhere, deactivated): sign out in every tab.
  if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/logout')) {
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

/**
 * Tells the API to end this session (it invalidates the token and removes the cookie).
 * keepalive lets the request finish even when the page is navigating away at the same moment.
 */
export function endServerSession() {
  return fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: tunnelHeaders, credentials: 'include', keepalive: true }).catch(() => null)
}

/** Calls the API and returns parsed JSON (null for 204). Throws ApiError with a plain-language message. */
export async function apiFetch(path, { method = 'GET', body } = {}) {
  const response = await send(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return null
  try {
    return await response.json()
  } catch {
    throw new ApiError(
      'The API returned an unexpected response. Check the API URL and deployment configuration.',
      response.status,
    )
  }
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
