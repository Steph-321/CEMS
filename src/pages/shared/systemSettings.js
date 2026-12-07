import { apiFetch } from '../../api/client.js'

/** Same values the database seeds, used until /api/settings answers (and by the self-checks). */
export const defaultSettings = { repairRatioPercent: 50, unassignedOverdueDays: 3, inspectionReminderDays: 7, quarterlyOccurrences: 4 }

let pending = null

/** Campus-wide settings from the database, fetched once per page load; refresh after the SuperAdmin saves. */
export function loadSettings(refresh = false) {
  if (refresh || !pending) pending = apiFetch('/settings').catch((error) => { pending = null; throw error })
  return pending
}
