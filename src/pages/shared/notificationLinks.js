/** Where a notification leads: the request itself, the schedule on the calendar, or the retirement list. */
export function notificationPage(item) {
  if (item.requestId) return `maintenance/${item.requestId}`
  if (item.scheduleId) return `schedule?schedule=SCH-${String(item.scheduleId).padStart(3, '0')}`
  if (item.notificationType === 'Audit') return 'retirement'
  if (item.notificationType === 'PasswordReset') return 'password-resets'
  return null
}
