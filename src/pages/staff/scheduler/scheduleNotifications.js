import { apiFetch } from '../../../api/client.js'
import { dateKey } from './scheduleDateUtils.js'

// Browser copy of the database schedules (new key so old browser-only demo schedules are ignored).
export const scheduleStorageKey = 'cems-schedules-cache'
// Browser copy of the user's database schedule notifications.
export const scheduleNotificationsStorageKey = 'cems-schedule-notifications-cache'
export const scheduleListEvent = 'cems-schedules-updated'
export const scheduleNotificationsEvent = 'cems-schedule-notifications-updated'
export const focusScheduleStorageKey = 'cems-calendar-focus-schedule'
export const calendarCreateRequestStorageKey = 'cems-calendar-create-inspection'

function dispatchStorageEvent(eventName, detail) {
  window.dispatchEvent(new CustomEvent(eventName, { detail }))
}

// Schedules and scoped maintenance reports live in the database; the calendar keeps their last combined copy.
// readScheduleList returns the last copy loaded, so pages can render at once; loadScheduleList refreshes it.
export function readScheduleList(includeArchived = false) {
  const saved = localStorage.getItem(scheduleStorageKey)
  const schedules = saved ? JSON.parse(saved) : []
  if (!Array.isArray(schedules)) throw new Error('Saved schedules are not in the expected format.')
  return includeArchived ? schedules : schedules.filter((schedule) => !schedule.archived)
}

export async function loadScheduleList() {
  const [schedules, requests] = await Promise.all([
    apiFetch('/equipmentschedule'),
    apiFetch('/maintenance'),
  ])
  const reportedEvents = requests.map((request) => {
    const reportedAt = new Date(request.submittedAt)
    if (Number.isNaN(reportedAt.getTime())) {
      throw new Error(`Report ${request.requestCode} has an invalid submission date.`)
    }
    const start = `${String(reportedAt.getHours()).padStart(2, '0')}:${String(reportedAt.getMinutes()).padStart(2, '0')}`
    return {
      id: `REP-${String(request.requestId).padStart(4, '0')}`,
      isReport: true,
      requestId: request.requestId,
      requestCode: request.requestCode,
      title: `Reported · ${request.equipmentName}`,
      equipmentId: request.equipmentId,
      equipment: `${request.equipmentName} · ${request.assetCode}`,
      department: request.departmentCode,
      type: 'Maintenance report',
      status: request.requestStatus,
      date: dateKey(reportedAt),
      start,
      end: start,
      location: request.location || '',
      coordinator: '',
      description: request.description || '',
      reportedAt: request.submittedAt,
      reportedBy: request.reportedBy || 'Unknown',
      issueCategory: request.issueCategory,
      severity: request.severity,
      scheduledScheduleId: request.scheduledScheduleId,
      scheduledDate: request.scheduledDate,
      scheduledStart: request.scheduledStart,
      scheduledEnd: request.scheduledEnd,
      scheduledType: request.scheduledType,
      scheduledStatus: request.scheduledStatus,
      scheduleNotes: request.scheduleNotes,
      archived: false,
    }
  })
  const events = [...schedules, ...reportedEvents]
  persistScheduleList(events)
  return events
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

// Schedule notifications are created by the API (changes when a schedule is saved; overdue and
// 7-day / 24-hour reminders by a background job) and read from GET /api/notifications.
function notificationKind(title) {
  if (title.endsWith('overdue')) return 'overdue'
  if (title.startsWith('Inspection in')) return 'upcoming'
  return 'changes'
}

export async function loadScheduleNotifications() {
  const { items } = await apiFetch('/notifications')
  const notifications = items
    .filter((item) => item.notificationType === 'Schedule')
    .map((item) => ({
      id: item.notificationId,
      type: notificationKind(item.title),
      title: item.title,
      message: item.message,
      // Same id format as the calendar's schedules (SCH-007).
      scheduleId: item.scheduleId ? `SCH-${String(item.scheduleId).padStart(3, '0')}` : null,
      createdAt: item.createdAt,
      read: item.isRead,
    }))
  persistScheduleNotifications(notifications)
  return notifications
}

/** Marks one notification read, or all of the user's notifications when notificationId is omitted. */
export async function markScheduleNotificationsRead(notificationId) {
  await apiFetch(notificationId ? `/notifications/${notificationId}/read` : '/notifications/read-all', { method: 'PATCH' })
  window.dispatchEvent(new Event('cems-notifications-changed'))
  return loadScheduleNotifications()
}
