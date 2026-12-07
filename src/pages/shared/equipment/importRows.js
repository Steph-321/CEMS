import { conditions, localToday, manualStatuses as statuses, maxUnitsPerSave } from './equipmentForm.js'

// Column headers of the downloadable template. parseCsv lower-cases headers, so matching ignores case.
export const templateHeaders = [
  'Equipment Name', 'Category', 'Brand', 'Model', 'Serial Number', 'Staff Equipment Tag', 'Department', 'Location',
  'Date Received', 'Unit Cost', 'Condition', 'Availability Status', 'Warranty Expiry', 'Warranty Coverage',
  'Useful Life (years)', 'Residual Value', 'Delivery Reference',
]

export const templateExample = [
  'Desktop PC', 'Computer Equipment', 'Dell', 'OptiPlex 7010', 'DL7010-A1X9', '', 'COTE', 'Computer Laboratory 1',
  localToday(), '52000', 'Good', 'Available', '', '3 years', '5', '5000', 'PO-2026-118',
]

/** Accepts YYYY-MM-DD, or M/D/YYYY as Excel often saves dates in CSV. Returns YYYY-MM-DD or null. */
export function parseDateCell(value) {
  const text = String(value || '').trim()
  let year, month, day
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(text)) [year, month, day] = text.split('-').map(Number)
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) [month, day, year] = text.split('/').map(Number)
  else return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

const parseNumber = (value) => {
  const text = String(value || '').replace(/[₱,\s]/g, '')
  if (!text) return null
  const number = Number(text)
  return Number.isFinite(number) ? number : NaN
}

const matchOption = (value, options, fallback) => {
  const text = String(value || '').trim()
  if (!text) return fallback
  return options.find((option) => option.toLowerCase() === text.toLowerCase()) || null
}

/**
 * Turns parsed CSV rows into API inputs plus a list of problems per row, so the preview can show
 * every issue before anything is sent. The server re-checks everything on save.
 */
export function buildImportRows(csvRows, { categories, departments, canChooseDepartment }) {
  const tooMany = csvRows.length > maxUnitsPerSave
  return csvRows.slice(0, maxUnitsPerSave).map((row, index) => {
    const problems = []
    const get = (header) => row[header.toLowerCase()] ?? ''

    const name = get('Equipment Name')
    if (!name) problems.push('Equipment name is missing.')

    const category = categories.find((item) => !item.isArchived
      && item.categoryName.toLowerCase() === get('Category').toLowerCase())
    if (!category) problems.push(`Category "${get('Category') || '(blank)'}" does not exist.`)

    let departmentId = 0
    if (canChooseDepartment) {
      const department = departments.find((item) => item.isActive && !item.isArchived
        && item.code.toLowerCase() === get('Department').toLowerCase())
      if (!department) problems.push(`Department "${get('Department') || '(blank)'}" does not exist.`)
      departmentId = department?.departmentId ?? 0
    }

    const assetDate = parseDateCell(get('Date Received'))
    if (!assetDate) problems.push('Date received must be YYYY-MM-DD or M/D/YYYY.')
    else if (assetDate > localToday()) problems.push('Date received cannot be in the future.')

    const cost = parseNumber(get('Unit Cost'))
    if (cost === null || Number.isNaN(cost) || cost < 0) problems.push('Unit cost must be a number of 0 or more.')

    const condition = matchOption(get('Condition'), conditions, 'Good')
    if (!condition) problems.push(`Condition must be one of: ${conditions.join(', ')}.`)
    const status = matchOption(get('Availability Status'), statuses, 'Available')
    if (!status) problems.push(`Availability status must be one of: ${statuses.join(', ')}.`)

    const warrantyText = get('Warranty Expiry')
    const warrantyExpiry = warrantyText ? parseDateCell(warrantyText) : null
    if (warrantyText && !warrantyExpiry) problems.push('Warranty expiry must be a valid date.')

    const usefulLife = parseNumber(get('Useful Life (years)'))
    if (Number.isNaN(usefulLife) || (usefulLife !== null && (usefulLife < 1 || usefulLife > 100 || !Number.isInteger(usefulLife)))) {
      problems.push('Useful life must be a whole number from 1 to 100.')
    }
    const residual = parseNumber(get('Residual Value'))
    if (Number.isNaN(residual) || (residual !== null && residual < 0)) problems.push('Residual value must be a number of 0 or more.')

    if (tooMany && index === 0) problems.push(`Only the first ${maxUnitsPerSave} rows can be imported at once. Split the file.`)

    const text = (header) => get(header) || null
    return {
      rowNumber: index + 1,
      problems,
      input: {
        departmentId,
        categoryId: category?.categoryId ?? 0,
        equipmentName: name,
        brand: text('Brand'),
        model: text('Model'),
        serialNumber: text('Serial Number'),
        staffAssetTag: text('Staff Equipment Tag') || text('Staff Asset Tag'),
        location: text('Location'),
        assetDate,
        acquisitionCost: Number.isNaN(cost) ? 0 : cost ?? 0,
        condition: condition || 'Good',
        availabilityStatus: status || 'Available',
        usefulLifeYears: Number.isNaN(usefulLife) ? null : usefulLife,
        residualValue: Number.isNaN(residual) ? null : residual,
        warrantyCoverage: text('Warranty Coverage'),
        warrantyExpiry,
        deliveryReference: text('Delivery Reference'),
      },
    }
  }).map((row, index, all) => {
    // Repeated serial numbers inside the file.
    const serial = row.input.serialNumber?.toLowerCase()
    if (serial && all.some((other, otherIndex) => otherIndex !== index && other.input.serialNumber?.toLowerCase() === serial)) {
      row.problems.push(`Serial number ${row.input.serialNumber} appears more than once in the file.`)
    }
    return row
  })
}
