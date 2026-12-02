import { initialSchedules } from '../../admin/adminData.jsx'
import { getCurrentUser } from '../../auth/localAuth.js'
import { dateKey, isInspectionSchedule, localDateTime } from './scheduleDateUtils.js'
import { findAccountByName, getLocalAccounts, normalizeSchedulerRole } from './schedulePermissions.js'

export const scheduleStorageKey = 'cems-staff-schedules'
export const scheduleNotificationsStorageKey = 'cems-schedule-notifications'
export const scheduleListEvent = 'cems-schedules-updated'
export const scheduleNotificationsEvent = 'cems-schedule-notifications-updated'
export const focusScheduleStorageKey = 'cems-calendar-focus-schedule'
export const calendarCreateRequestStorageKey = 'cems-calendar-create-inspection'

function dispatchStorageEvent(eventName, detail) {
  window.dispatchEvent(new CustomEvent(eventName, { detail }))
}

// Schedules are never deleted, only archived. Pages that save the list back must pass
// includeArchived = true, otherwise saving would drop the archived records.
export function readScheduleList(includeArchived = false) {
  const saved = localStorage.getItem(scheduleStorageKey)
  const schedules = saved ? JSON.parse(saved) : initialSchedules.map((schedule) => ({ ...schedule }))
  if (!Array.isArray(schedules)) throw new Error('Saved schedules are not in the expected format.')
  return includeArchived ? schedules : schedules.filter((schedule) => !schedule.archived)
}

export function persistScheduleList(schedules, dispatch = true) {
  localStorage.setItem(scheduleStorageKey, JSON.stringify(schedules))
  if (dispatch) dispatchStorageEvent(scheduleListEvent, { schedules })
}

export function readScheduleNotifications() {
  const saved = localStorage.getItem(scheduleNotificationsStorageKey)
  const notifications = saved ? JSON.parse(saved) : []
  if (!Array.isArray(notifications)) throw new Error('Saved schedule notifications are not in the expected format.')
  return notifications
}

export function persistScheduleNotifications(notifications, dispatch = true) {
  localStorage.setItem(scheduleNotificationsStorageKey, JSON.stringify(notifications))
  if (dispatch) dispatchStorageEvent(scheduleNotificationsEvent, { notifications })
}

function getRecipients(schedule) {
  const accounts = getLocalAccounts()
  const adminUserIds = accounts
    .filter((account) => ['admin', 'superadmin'].includes(normalizeSchedulerRole(account.role)))
    .map((account) => account.id)
  const coordinatorAccount = findAccountByName(schedule.coordinator)
  const currentUser = getCurrentUser()
  const recipientUserIds = new Set([
    ...adminUserIds,
    schedule.assignedToUserId,
    coordinatorAccount?.id,
  ].filter(Boolean))
  if (currentUser && ['admin', 'superadmin'].includes(normalizeSchedulerRole(currentUser.role))) {
    recipientUserIds.add(currentUser.id)
  }
  return {
    recipientUserIds: [...recipientUserIds],
    recipientRoles: ['admin', 'superadmin'],
    recipientNames: [schedule.coordinator].filter(Boolean),
  }
}

function createNotification({
  type,
  title,
  message,
  schedule,
  createdAt,
  dedupeKey,
}) {
  const recipients = getRecipients(schedule)
  return {
    id: globalThis.crypto?.randomUUID?.() || `notice-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    type,
    title,
    message,
    scheduleId: schedule.id,
    scheduleDate: schedule.date,
    recipientUserIds: recipients.recipientUserIds,
    recipientRoles: recipients.recipientRoles,
    recipientNames: recipients.recipientNames,
    createdAt: createdAt.toISOString(),
    read: false,
    ...(dedupeKey ? { dedupeKey } : {}),
  }
}

export function createScheduleChangeNotification({ action, schedule, actorName, count = 1 }) {
  const actionText = {
    created: 'created',
    updated: 'updated',
    canceled: 'canceled',
    archived: 'archived',
  }[action]
  if (!actionText) throw new Error(`Unsupported schedule notification action: ${action}`)

  const summary = count > 1 ? ` (${count} occurrences)` : ''
  const scheduleType = isInspectionSchedule(schedule) ? 'Inspection' : 'Schedule'
  return createNotification({
    type: 'changes',
    title: `${scheduleType} ${actionText}`,
    message: `${schedule.title}${summary} was ${actionText}${actorName ? ` by ${actorName}` : ''}.`,
    schedule,
    createdAt: new Date(),
  })
}

export function appendScheduleChangeNotification(options) {
  const notification = createScheduleChangeNotification(options)
  persistScheduleNotifications([notification, ...readScheduleNotifications()])
  return notification
}

export function evaluateScheduleAlerts(schedules, notifications, now = new Date()) {
  const today = dateKey(now)
  const nextSchedules = schedules.map((schedule) => ({ ...schedule }))
  const nextNotifications = [...notifications]
  const dedupeKeys = new Set(notifications.map((notification) => notification.dedupeKey).filter(Boolean))
  const createdNotifications = []
  let schedulesChanged = false

  const addNotice = (noticeOptions) => {
    const notification = createNotification({ ...noticeOptions, createdAt: now })
    nextNotifications.unshift(notification)
    createdNotifications.push(notification)
    if (notification.dedupeKey) dedupeKeys.add(notification.dedupeKey)
  }

  for (const schedule of nextSchedules) {
    if (!isInspectionSchedule(schedule)) continue
    const status = String(schedule.status || '').toLowerCase()
    if (status === 'completed' || status === 'cancelled') continue

    if (schedule.date < today) {
      if (schedule.status !== 'Overdue') {
        schedule.status = 'Overdue'
        schedulesChanged = true
      }
      const dedupeKey = `overdue:${schedule.id}`
      if (!dedupeKeys.has(dedupeKey)) {
        addNotice({
          type: 'overdue',
          title: 'Inspection overdue',
          message: `${schedule.title} was scheduled for ${schedule.date} and is not marked completed.`,
          schedule,
          createdAt: now,
          dedupeKey,
        })
      }
      continue
    }

    if (schedule.status === 'Overdue') {
      schedule.status = 'Scheduled'
      schedulesChanged = true
    }
    const startsAt = localDateTime(schedule.date, schedule.start)
    if (startsAt <= now) continue

    for (const reminder of [
      { key: '7d', offset: 7 * 24 * 60 * 60 * 1000, label: '7 days' },
      { key: '24h', offset: 24 * 60 * 60 * 1000, label: '24 hours' },
    ]) {
      const dedupeKey = `upcoming:${schedule.id}:${reminder.key}`
      if (now >= new Date(startsAt.getTime() - reminder.offset) && !dedupeKeys.has(dedupeKey)) {
        addNotice({
          type: 'upcoming',
          title: `Inspection in ${reminder.label}`,
          message: `${schedule.title} is scheduled for ${schedule.date} at ${schedule.start}.`,
          schedule,
          createdAt: now,
          dedupeKey,
        })
      }
    }
  }

  return {
    schedules: nextSchedules,
    notifications: nextNotifications,
    createdNotifications,
    schedulesChanged,
  }
}

export function isNotificationForUser(notification, role, actor) {
  if (['admin', 'superadmin'].includes(role) && notification.recipientRoles?.includes(role)) return true
  if (actor?.id && notification.recipientUserIds?.includes(actor.id)) return true
  const actorName = actor?.name?.trim().toLowerCase()
  return Boolean(actorName && notification.recipientNames?.some((name) => name.trim().toLowerCase() === actorName))
}
