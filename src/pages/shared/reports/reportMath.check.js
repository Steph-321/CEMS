// Self-check: node src/pages/shared/reports/reportMath.check.js
import assert from 'node:assert/strict'
import { averageTurnaroundDays, depreciation, monthsBetween, retirementReasons } from './reportMath.js'

assert.equal(monthsBetween('2024-01-15', '2024-07-14'), 5)
assert.equal(monthsBetween('2024-01-15', '2024-07-15'), 6)
assert.equal(monthsBetween('2026-05-01', '2026-01-01'), 0)

// ₱50,000 laptop, ₱5,000 residual, 5 years → ₱9,000/yr; 18 months in → ₱13,500 accumulated.
const laptop = { acquisitionCost: 50000, residualValue: 5000, usefulLifeYears: 5, assetDate: '2025-01-01', repairCost: 0 }
assert.deepEqual(depreciation(laptop, '2026-07-01'), { annual: 9000, accumulated: 13500, bookValue: 36500, fullyDepreciated: false })
// Never below residual once fully depreciated.
assert.equal(depreciation(laptop, '2040-01-01').bookValue, 5000)
// No useful life → cannot be calculated. Missing residual counts as 0.
assert.equal(depreciation({ ...laptop, usefulLifeYears: null }, '2026-07-01'), null)
assert.equal(depreciation({ ...laptop, residualValue: null }, '2026-01-01').annual, 10000)

assert.deepEqual(retirementReasons({ ...laptop, repairCost: 25000 }, '2026-01-01'), ['Repairs at 50% of cost'])
assert.deepEqual(retirementReasons(laptop, '2030-01-01'), ['Past useful life'])
assert.deepEqual(retirementReasons({ ...laptop, availabilityStatus: 'Out of Service' }, '2026-01-01'), ['Unserviceable'])
assert.deepEqual(retirementReasons(laptop, '2026-01-01'), [])
assert.deepEqual(retirementReasons({ ...laptop, repairCost: 15000 }, '2026-01-01', 0.3), ['Repairs at 30% of cost'], 'the Settings threshold replaces 50%')

assert.equal(averageTurnaroundDays([
  { submittedAt: '2026-01-01T00:00:00Z', closedAt: '2026-01-03T00:00:00Z' },
  { submittedAt: '2026-01-01T00:00:00Z', closedAt: '2026-01-02T00:00:00Z' },
  { submittedAt: '2026-01-01T00:00:00Z', closedAt: null },
]), 1.5)
assert.equal(averageTurnaroundDays([]), null)

console.log('reportMath: all checks passed')
