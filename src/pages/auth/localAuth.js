// Session helpers.
// The server is the only authority on who is signed in: the login token is in an HttpOnly cookie that
// JavaScript cannot read, and the signed-in user's details (including their role) are kept only in this
// module's memory, loaded from GET /api/auth/me. Nothing here can be edited in DevTools to change who you are.
import { ApiError, apiFetch, endServerSession } from '../../api/client.js'

// Shared by every open tab, so activity in one tab keeps the others signed in too. Not a secret: it only holds a time.
const lastActivityStorageKey = 'cems-last-activity'
export const idleTimeoutMs = 30 * 60 * 1000

/** The signed-in user, from the server. Lives only in memory: a page reload asks the server again. */
let currentUser = null

/** Records that the signed-in user just did something (App.jsx calls this on clicks, typing, scrolling). */
export function touchActivity() {
  localStorage.setItem(lastActivityStorageKey, String(Date.now()))
}

/** Saves the signed-in user's own name and email to the database, then refreshes the session copy. */
export async function updateMyProfile(details) {
  const name = String(details.name || '').trim()
  const email = String(details.email || '').trim()
  if (!name || !email) throw new Error('Name and email are required.')

  // The server asks for the current password only when the email changes.
  const saved = await apiFetch('/auth/profile', {
    method: 'PUT',
    body: { fullName: name, email, currentPassword: details.currentPassword || null },
  })
  return saveCurrentUser({ ...getCurrentUser(), name: saved.fullName, email: saved.email })
}

export const profileChangedEvent = 'cems-profile-changed'

/** Saves the signed-in user's profile picture (a name from uploadPhoto, or '' to remove it) to the database. */
export async function updateMyProfilePhoto(fileName) {
  const saved = await apiFetch('/auth/profile-photo', { method: 'PUT', body: { photo: fileName || null } })
  const user = saveCurrentUser({ ...getCurrentUser(), profilePhoto: saved.profilePhoto })
  window.dispatchEvent(new Event(profileChangedEvent))
  return user
}

/** Keeps the details the server returned for the signed-in user (in memory only). */
export function saveCurrentUser(account) {
  currentUser = {
    id: String(account.id),
    name: String(account.name),
    username: String(account.username),
    email: String(account.email),
    role: String(account.role),
    department: account.role === 'SuperAdmin' ? '' : account.department || '',
    status: String(account.status || 'Active'),
    mustChangePassword: Boolean(account.mustChangePassword),
    profilePhoto: account.profilePhoto || '',
  }
  touchActivity()
  return currentUser
}

/** The signed-in user, or null. Also ends the session after 30 minutes without any activity. */
export function getCurrentUser() {
  if (!currentUser) return null
  const lastActivity = Number(localStorage.getItem(lastActivityStorageKey))
  if (lastActivity && Date.now() - lastActivity > idleTimeoutMs) {
    clearCurrentUser()
    return null
  }
  return currentUser
}

function fromServer(me) {
  if (!me || typeof me !== 'object' || me.userId == null || !Number.isInteger(Number(me.userId))) {
    throw new ApiError(
      'The sign-in service returned an unexpected response. Check the production API configuration.',
      502,
    )
  }

  return {
    id: me.userId,
    name: me.fullName,
    username: me.username,
    email: me.email,
    role: me.role,
    department: me.departmentCode || '',
    mustChangePassword: me.mustChangePassword,
    profilePhoto: me.profilePhoto,
  }
}

/**
 * Asks the server who is signed in (the cookie is sent automatically). Called once when the app loads,
 * before any protected page is shown. Returns the user, or null when there is no valid session.
 */
export async function restoreSession() {
  try {
    return saveCurrentUser(fromServer(await apiFetch('/auth/me')))
  } catch {
    currentUser = null
    return null
  }
}

/** Called after the user replaces their password. The server already put a new token in the cookie. */
export function markPasswordChanged() {
  const user = getCurrentUser()
  if (user) saveCurrentUser({ ...user, mustChangePassword: false })
}

/** Removes every browser copy of CEMS data, so the next person on this browser sees none of it. */
function clearBrowserData() {
  currentUser = null
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('cems-')) localStorage.removeItem(key)
  }
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('cems-')) sessionStorage.removeItem(key)
  }
}

/** Signs out: the server invalidates the token (on every device) and deletes the cookie; local copies are wiped. */
export function clearCurrentUser() {
  const wasSignedIn = currentUser !== null
  clearBrowserData()
  if (wasSignedIn) endServerSession()
}

/**
 * Signs in against the database through the API. The API answers with the user's details and sets the
 * HttpOnly session cookie; no token ever reaches this code.
 * Throws ApiError (401 wrong username/password or deactivated, 429 locked after too many wrong passwords,
 * 0 when the API cannot be reached).
 */
export async function signInWithApi(identifier, password) {
  const result = await apiFetch('/auth/login', {
    method: 'POST',
    body: { usernameOrEmail: identifier, password },
  })
  clearBrowserData()
  return saveCurrentUser(fromServer(result))
}

/** Same rules as PasswordRules on the server, checked in the browser for a quicker message. Returns '' when fine. */
export function passwordProblem(current, next, confirm) {
  if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) return 'Use at least 8 characters with a letter and a number.'
  if (next !== confirm) return 'The new passwords do not match.'
  if (next === current) return 'Choose a password different from your current one.'
  return ''
}
