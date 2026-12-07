// Self-check: node src/pages/shared/maintenance/maintenanceDisplay.check.js
import assert from 'node:assert/strict'
import { departmentSummary, isOverdue } from './maintenanceDisplay.js'

const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString()
const requests = [
  { departmentCode: 'CHMT', requestStatus: 'Unassigned', submittedAt: daysAgo(5) },
  { departmentCode: 'CHMT', requestStatus: 'Unassigned', submittedAt: daysAgo(1) },
  { departmentCode: 'CHMT', requestStatus: 'For Review', submittedAt: daysAgo(9) },
  { departmentCode: 'CHMT', requestStatus: 'Completed', submittedAt: daysAgo(20) },
  { departmentCode: 'COTE', requestStatus: 'Assigned', submittedAt: daysAgo(10) },
]

assert.equal(isOverdue(requests[0]), true)
assert.equal(isOverdue(requests[1]), false)
assert.equal(isOverdue(requests[4]), false, 'assigned work is never overdue, however old')
assert.equal(isOverdue(requests[1], 1), true, 'the Settings value replaces the 3-day default')

assert.deepEqual(departmentSummary(['CAS', 'CHMT', 'COTE'], requests), [
  { code: 'CAS', open: 0, unassigned: 0, overdue: 0, forReview: 0, oldestWaitDays: null },
  { code: 'CHMT', open: 3, unassigned: 2, overdue: 1, forReview: 1, oldestWaitDays: 5 },
  { code: 'COTE', open: 1, unassigned: 0, overdue: 0, forReview: 0, oldestWaitDays: null },
])

console.log('maintenanceDisplay: all checks passed')
