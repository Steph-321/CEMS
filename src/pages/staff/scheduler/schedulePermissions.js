import { useEffect, useState } from 'react'
import { initialUsers } from '../../admin/adminData.jsx'
import { getCurrentUser } from '../../auth/localAuth.js'

export function normalizeSchedulerRole(role) {
  const normalized = String(role || '').trim().toLowerCase().replace(/[\s_-]/g, '')
  if (normalized === 'superadmin') return 'superadmin'
  if (['admin', 'administrator'].includes(normalized)) return 'admin'
  if (normalized === 'staff') return 'staff'
  if (normalized === 'viewer') return 'viewer'
  return null
}

const permissionMatrix = {
  superadmin: {
    canCreateSchedule: true,
    canEditSchedule: true,
    canArchiveSchedule: true,
    canManageQuarterlyRules: true,
    canUpdateStatus: true,
  },
  admin: {
    canCreateSchedule: true,
    canEditSchedule: true,
    canArchiveSchedule: true,
    canManageQuarterlyRules: false,
    canUpdateStatus: true,
  },
  staff: {
    canCreateSchedule: true,
    canEditSchedule: true,
    canArchiveSchedule: true,
    canManageQuarterlyRules: false,
    canUpdateStatus: true,
  },
  viewer: {
    canCreateSchedule: false,
    canEditSchedule: false,
    canArchiveSchedule: false,
    canManageQuarterlyRules: false,
    canUpdateStatus: false,
  },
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

export function getSchedulePermissions(role, schedule = null, actor = getScheduleActor(role), {
  type = 'Inspection appointment',
  frequency = 'manual',
} = {}) {
  const normalizedRole = normalizeSchedulerRole(role)
  const actorId = actor?.id
  const actorName = actor?.name?.trim().toLowerCase()
  const isAdmin = normalizedRole === 'admin' || normalizedRole === 'superadmin'
  const isStaff = normalizedRole === 'staff'
  const isCreatedByActor = Boolean(
    schedule
    && ((actorId && schedule.createdByUserId === actorId)
      || (actorName && schedule.createdByName?.trim().toLowerCase() === actorName)),
  )
  const isAssignedToActor = Boolean(
    schedule
    && ((actorId && (schedule.createdByUserId === actorId || schedule.assignedToUserId === actorId))
      || (actorName && schedule.coordinator?.trim().toLowerCase() === actorName)),
  )
  const permissions = permissionMatrix[normalizedRole] || permissionMatrix.viewer

  return {
    canCreateSchedule: permissions.canCreateSchedule
      && (!isStaff || String(type || '').toLowerCase().includes('inspect'))
      && (frequency !== 'quarterly' || isAdmin),
    canEditSchedule: permissions.canEditSchedule && (!isStaff || isAssignedToActor),
    canArchiveSchedule: permissions.canArchiveSchedule && (!isStaff || isCreatedByActor),
    canManageQuarterlyRules: permissions.canManageQuarterlyRules,
    canUpdateStatus: permissions.canUpdateStatus && (!isStaff || isAssignedToActor),
  }
}

export function canCreateSchedule(role, type, frequency = 'manual') {
  return getSchedulePermissions(role, null, undefined, { type, frequency }).canCreateSchedule
}

export function canEditSchedule(role, schedule, actor) {
  return getSchedulePermissions(role, schedule, actor).canEditSchedule
}

export function canCancelSchedule(role, schedule, actor) {
  return getSchedulePermissions(role, schedule, actor).canArchiveSchedule
}

export function canManageQuarterlySeries(role) {
  const normalizedRole = normalizeSchedulerRole(role)
  return normalizedRole === 'admin' || normalizedRole === 'superadmin'
}
