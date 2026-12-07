// Values must match the CHECK constraints in CemsDbContext and the lists in EquipmentController.
export const conditions = ['Good', 'Fair', 'Needs Repair', 'Unserviceable']
export const statuses = ['Available', 'Under Maintenance', 'Out of Service', 'Retired']
// The only statuses a person sets by hand; Under Maintenance and Retired come from the maintenance and retirement workflows.
export const manualStatuses = ['Available', 'Out of Service']
export const warrantyCoverageOptions = ['1 year', '2 years', '3 years', '5 years', 'No warranty', 'Unknown']
export const maxUnitsPerSave = 200

/** Today's date in the user's time zone as YYYY-MM-DD (toISOString would give the UTC date). */
export function localToday() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function emptyDetails(departmentId = '') {
  return {
    departmentId, categoryId: '', equipmentName: '', brand: '', model: '', serialNumber: '', staffAssetTag: '',
    location: '', assetDate: localToday(), acquisitionCost: '', condition: 'Good', availabilityStatus: 'Available',
    usefulLifeYears: '', residualValue: '', warrantyCoverage: '', warrantyExpiry: '', deliveryReference: '',
  }
}

/** API record → form values (null becomes '' so inputs stay controlled). */
export function detailsFromDto(dto) {
  const details = emptyDetails()
  Object.keys(details).forEach((key) => { details[key] = dto[key] ?? '' })
  return details
}

/** Form values → the EquipmentInput the API expects. */
export function toInput(details) {
  const text = (value) => String(value ?? '').trim() || null
  const number = (value) => (value === '' || value == null ? null : Number(value))
  return {
    departmentId: Number(details.departmentId) || 0,
    categoryId: Number(details.categoryId) || 0,
    equipmentName: String(details.equipmentName).trim(),
    brand: text(details.brand),
    model: text(details.model),
    serialNumber: text(details.serialNumber),
    staffAssetTag: text(details.staffAssetTag),
    location: text(details.location),
    assetDate: details.assetDate,
    acquisitionCost: Number(details.acquisitionCost) || 0,
    condition: details.condition,
    availabilityStatus: details.availabilityStatus,
    usefulLifeYears: number(details.usefulLifeYears),
    residualValue: number(details.residualValue),
    warrantyCoverage: text(details.warrantyCoverage),
    warrantyExpiry: details.warrantyExpiry || null,
    deliveryReference: text(details.deliveryReference),
  }
}

/** Serial numbers that appear more than once in the list (case-insensitive), as a Set of lower-cased values. */
export function findRepeatedSerials(serials) {
  const seen = new Set()
  const repeated = new Set()
  serials.map((serial) => serial.trim().toLowerCase()).filter(Boolean).forEach((serial) => {
    if (seen.has(serial)) repeated.add(serial)
    seen.add(serial)
  })
  return repeated
}

/**
 * Asset code for the unit at `offset` in a save, from the API's preview { prefix, nextNumber }.
 * Same format the server uses: COTE-2026-00031. This is the value printed in the QR label.
 */
export function formatAssetCode(preview, offset = 0) {
  return `${preview.prefix}${String(preview.nextNumber + offset).padStart(5, '0')}`
}

export function formatPeso(value) {
  return `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatDate(value) {
  if (!value) return 'Not recorded'
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

export function statusBadgeClass(asset) {
  if (asset.isArchived) return 'user-inactive'
  if (asset.availabilityStatus === 'Available') return 'available'
  if (asset.availabilityStatus === 'Under Maintenance') return 'maintenance'
  return 'inspection'
}
