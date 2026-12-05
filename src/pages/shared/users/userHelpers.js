import { getCurrentUser } from '../../auth/localAuth.js'

export function readSignedInUser() {
  try {
    return getCurrentUser()
  } catch {
    return null
  }
}

/** Shows a stored UTC time in the viewer's local time, e.g. "Dec 2, 2026, 1:11 AM". */
export function formatDateTime(value) {
  if (!value) return 'Never'
  return new Date(value).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

export function departmentLabel(user) {
  return user.role === 'SuperAdmin' ? 'All departments' : user.departmentCode || '—'
}

/** The Staff role is shown as "Technician" everywhere people read it; the stored role name stays "Staff". */
export function roleLabel(role) {
  return role === 'Staff' ? 'Technician' : role
}
