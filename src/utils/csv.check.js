// Self-check for csv.js. Run: node src/utils/csv.check.js
import assert from 'node:assert/strict'
import { parseCsv, toCsv } from './csv.js'

const excelExport = '\uFEFFName,Serial Number,Cost\r\n"Dell, OptiPlex","SN ""A""1",52000\r\n\r\nMonitor,,10500\r\n'
assert.deepEqual(parseCsv(excelExport), [
  { name: 'Dell, OptiPlex', 'serial number': 'SN "A"1', cost: '52000' },
  { name: 'Monitor', 'serial number': '', cost: '10500' },
])

assert.deepEqual(parseCsv('a,b\n"line\nbreak",2'), [{ a: 'line\nbreak', b: '2' }])
assert.deepEqual(parseCsv('a,b\n1'), [{ a: '1', b: '' }])
assert.deepEqual(parseCsv(''), [])

const roundTrip = toCsv(['name', 'note'], [['PC, lab 1', 'say "hi"']])
assert.deepEqual(parseCsv(roundTrip), [{ name: 'PC, lab 1', note: 'say "hi"' }])

console.log('csv.js: all checks passed')
