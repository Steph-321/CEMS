import { useEffect, useState } from 'react'
import { initialUsers } from '../../admin/adminData.jsx'
import { getCurrentUser } from '../../auth/localAuth.js'

export function normalizeSchedulerRole(role) {
  const normalized = String(role || '').trim().toLowerCase()
  if (['admin', 'administrator', 'superadmin'].includes(normalized)) return 'admin'
  if (normalized === 'staff') return 'staff'
  if (normalized === 'viewer') return 'viewer'
  return null
}

export function getLocalAccounts() {
  const saved = localStorage.getItem('cems-admin-users')
  const storedAccounts = saved ? JSON.parse(saved) : []
  if (!Array.isArray(storedAccounts)) {
    throw new Error('Saved user accounts are not in the expected format.')
  }
  const accountsById = new Map()
  for (const account of [...initialUsers, ...storedAccounts]) {
    if (account && typeof account.id === 'string') accountsById.set(account.id, account)
  }
  return [...accountsById.values()]
}

export function getSchedulerRole() {
  return normalizeSchedulerRole(getCurrentUser()?.role) || 'staff'
}

export function useSchedulerRole() {
  const [role, setRole] = useState(getSchedulerRole)

  useEffect(() => {
    const syncRole = () => setRole(getSchedulerRole())
    window.addEventListener('storage', syncRole)
    return () => {
      window.removeEventListener('storage', syncRole)
    }
  }, [])

  return { role }
}

export function getScheduleActor(role) {
  const currentUser = getCurrentUser()
  if (currentUser && normalizeSchedulerRole(currentUser.role) === role) return currentUser

  const account = getLocalAccounts().find((candidate) => (
    normalizeSchedulerRole(candidate.role) === role && candidate.status !== 'Deactivated'
  ))
  return account || null
}

export function findAccountByName(name) {
  const normalizedName = String(name || '').trim().toLowerCase()
  if (!normalizedName) return null
  return getLocalAccounts().find((account) => account.name?.trim().toLowerCase() === normalizedName) || null
}

export function canCreateSchedule(role, type, frequency = 'manual') {
  const normalizedRole = normalizeSchedulerRole(role)
  if (normalizedRole === 'admin') return true
  return normalizedRole === 'staff'
    && String(type || '').toLowerCase().includes('inspect')
    && frequency !== 'quarterly'
}

export function canEditSchedule(role, schedule, actor = getScheduleActor(role)) {
  const normalizedRole = normalizeSchedulerRole(role)
  if (normalizedRole === 'admin') return true
  if (normalizedRole !== 'staff' || !schedule) return false
  const actorId = actor?.id
  const actorName = actor?.name?.trim().toLowerCase()
  return Boolean(
    (actorId && (schedule.createdByUserId === actorId || schedule.assignedToUserId === actorId))
    || (actorName && schedule.coordinator?.trim().toLowerCase() === actorName),
  )
}

export function canCancelSchedule(role, schedule, actor = getScheduleActor(role)) {
  const normalizedRole = normalizeSchedulerRole(role)
  if (normalizedRole === 'admin') return true
  if (normalizedRole !== 'staff' || !schedule) return false
  const actorId = actor?.id
  const actorName = actor?.name?.trim().toLowerCase()
  return Boolean(
    (actorId && schedule.createdByUserId === actorId)
    || (actorName && schedule.createdByName?.trim().toLowerCase() === actorName),
  )
}

export function canManageQuarterlySeries(role) {
  return normalizeSchedulerRole(role) === 'admin'
}
