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
