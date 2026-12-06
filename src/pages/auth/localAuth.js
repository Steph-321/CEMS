// Session helpers. Accounts live in the database; the browser only keeps the signed-in
// user's details and the API token (see hasValidApiToken).
import { apiFetch, getApiToken, setApiToken } from '../../api/client.js'

const currentUserStorageKey = 'cems-current-user'

/** Saves the signed-in user's own name and email to the database, then refreshes the session copy. */
export async function updateMyProfile(details) {
  const name = String(details.name || '').trim()
  const email = String(details.email || '').trim()
  if (!name || !email) throw new Error('Name and email are required.')

  const saved = await apiFetch('/auth/profile', { method: 'PUT', body: { fullName: name, email } })
  return saveCurrentUser({ ...getCurrentUser(), name: saved.fullName, email: saved.email })
}

export function saveCurrentUser(account) {
  const currentUser = {
    id: String(account.id),
    name: String(account.name),
    username: String(account.username),
    email: String(account.email),
    role: String(account.role),
    department: account.role === 'SuperAdmin' ? '' : account.department || '',
    status: String(account.status),
    mustChangePassword: Boolean(account.mustChangePassword),
  }
  localStorage.setItem(currentUserStorageKey, JSON.stringify(currentUser))
  return currentUser
}

/** True when the stored API token exists and has not expired (reads the token's "exp" claim). */
function hasValidApiToken() {
  const token = getApiToken()
  if (!token) return false
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now()
  } catch {
    return false
  }
}

export function getCurrentUser() {
  const saved = localStorage.getItem(currentUserStorageKey)
  if (!saved) return null

  // A session counts only if it came from a database login that is still valid.
  // This also ends sessions left over from the old browser-only demo accounts.
  if (!hasValidApiToken()) {
    clearCurrentUser()
    return null
  }

  const account = JSON.parse(saved)
  const requiredFields = ['id', 'name', 'username', 'email', 'role', 'status']
  if (!account || typeof account !== 'object' || requiredFields.some((field) => typeof account[field] !== 'string')) {
    throw new Error('The saved login session is not in the expected format.')
  }
  return account
}

/** Called after the user replaces a temporary password: stores the new unrestricted token. */
export function markPasswordChanged(token) {
  if (token) setApiToken(token)
  const user = getCurrentUser()
  if (user) saveCurrentUser({ ...user, mustChangePassword: false })
}

/** Ends the session and removes every browser copy of database data, so the next user on this browser sees none of it. */
export function clearCurrentUser() {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('cems-')) localStorage.removeItem(key)
  }
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('cems-')) sessionStorage.removeItem(key)
  }
  setApiToken(null)
}

/**
 * Signs in against the database through the API and stores the session token.
 * Throws ApiError (status 401 for a wrong username/password or a deactivated account,
 * 0 when the API cannot be reached).
 */
export async function signInWithApi(identifier, password) {
  const result = await apiFetch('/auth/login', {
    method: 'POST',
    body: { usernameOrEmail: identifier, password },
  })
  clearCurrentUser()
  setApiToken(result.token)
  return saveCurrentUser({
    id: String(result.userId),
    name: result.fullName,
    username: result.username,
    email: result.email,
    role: result.role,
    department: result.departmentCode || '',
    status: 'Active',
    mustChangePassword: result.mustChangePassword,
  })
}

/** Same rules as PasswordRules on the server, checked in the browser for a quicker message. Returns '' when fine. */
export function passwordProblem(current, next, confirm) {
  if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) return 'Use at least 8 characters with a letter and a number.'
  if (next !== confirm) return 'The new passwords do not match.'
  if (next === current) return 'Choose a password different from your current one.'
  return ''
}
