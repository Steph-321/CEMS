// Self-check for importRows.js. Run: node src/pages/shared/equipment/importRows.check.js
import assert from 'node:assert/strict'
import { parseCsv } from '../../../utils/csv.js'
import { buildImportRows, parseDateCell } from './importRows.js'

assert.equal(parseDateCell('2026-03-07'), '2026-03-07')
assert.equal(parseDateCell('3/7/2026'), '2026-03-07')
assert.equal(parseDateCell('2/30/2026'), null)
assert.equal(parseDateCell('07-03-2026'), null)

const lookups = {
  categories: [{ categoryId: 1, categoryName: 'Computer Equipment', isArchived: false }],
  departments: [{ departmentId: 1, code: 'COTE', isActive: true, isArchived: false }],
  canChooseDepartment: true,
}
const csv = [
  'Equipment Name,Category,Department,Date Received,Unit Cost,Condition,Serial Number',
  'Desktop PC,computer equipment,cote,1/15/2026,"₱52,000",good,SN-1',
  ',Printers,XYZ,2026-13-01,abc,Broken,sn-1',
].join('\n')
const [good, bad] = buildImportRows(parseCsv(csv), lookups)

assert.deepEqual(good.problems, ['Serial number SN-1 appears more than once in the file.'])
assert.equal(good.input.categoryId, 1)
assert.equal(good.input.departmentId, 1)
assert.equal(good.input.assetDate, '2026-01-15')
assert.equal(good.input.acquisitionCost, 52000)
assert.equal(good.input.condition, 'Good')
assert.equal(good.input.availabilityStatus, 'Available')

assert.equal(bad.problems.length, 7) // name, category, department, date, cost, condition, duplicate serial
console.log('importRows.js: all checks passed')
