// Shared labels and badge colours for the maintenance workflow.
export const issueCategories = ['Hardware Failure', 'Damage', 'Software Issue', 'Preventive Maintenance', 'Other']
export const severities = ['Low', 'Medium', 'High', 'Critical']

// Queue tabs and the request statuses each one contains.
export const queueTabs = [
  ['Unassigned', ['Unassigned']],
  ['In repair', ['Assigned', 'In Progress']],
  ['For review', ['For Review']],
  ['Closed', ['Completed', 'Unserviceable', 'Cancelled']],
]

export function statusBadge(status) {
  if (status === 'Unassigned') return 'inspection'
  if (status === 'Completed') return 'available'
  if (status === 'Unserviceable' || status === 'Cancelled') return 'user-inactive'
  return 'maintenance'
}

export function severityBadge(severity) {
  if (severity === 'Critical' || severity === 'High') return 'inspection'
  if (severity === 'Medium') return 'maintenance'
  return 'available'
}

/** Whole days since a UTC timestamp, for "waiting 3 days". */
export function daysSince(value) {
  return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86400000))
}

/** Default for "unassigned this many days or more is overdue"; the SuperAdmin changes it in Settings. */
export const overdueAfterDays = 3

export function isOverdue(request, days = overdueAfterDays) {
  return request.requestStatus === 'Unassigned' && daysSince(request.submittedAt) >= days
}

const openStatuses = ['Unassigned', 'Assigned', 'In Progress', 'For Review']

/** Per-department counts for the SuperAdmin's overview; departments with no requests show zeros. */
export function departmentSummary(departmentCodes, requests, days = overdueAfterDays) {
  return departmentCodes.map((code) => {
    const open = requests.filter((request) => request.departmentCode === code && openStatuses.includes(request.requestStatus))
    const unassigned = open.filter((request) => request.requestStatus === 'Unassigned')
    return {
      code,
      open: open.length,
      unassigned: unassigned.length,
      overdue: unassigned.filter((request) => isOverdue(request, days)).length,
      forReview: open.filter((request) => request.requestStatus === 'For Review').length,
      oldestWaitDays: unassigned.length ? Math.max(...unassigned.map((request) => daysSince(request.submittedAt))) : null,
    }
  })
}
