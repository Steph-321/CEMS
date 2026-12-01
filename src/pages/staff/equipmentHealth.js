import { dateKey, isInspectionSchedule } from './scheduler/scheduleDateUtils.js'

export const inventoryHealthFilterStorageKey = 'cems-inventory-health-filter'

export const equipmentHealthCategories = [
  { label: 'Operational', filter: 'Available', color: '#16a34a' },
  { label: 'Under Maintenance', filter: 'Under Maintenance', color: '#d97706' },
  { label: 'Needs Inspection', filter: 'Needs Inspection', color: '#e11d48' },
  { label: 'Out of Service', filter: 'Out of Service', color: '#64748b' },
]

export function getAssetsNeedingInspection(assets, schedules, today = dateKey(new Date())) {
  const inspectionEquipment = schedules
    .filter((schedule) => (
      isInspectionSchedule(schedule)
      && schedule.date < today
      && !['completed', 'cancelled'].includes(String(schedule.status || '').toLowerCase())
    ))
    .map((schedule) => schedule.equipment || '')

  return new Set(assets
    .filter((asset) => asset.status === 'Available')
    .filter((asset) => inspectionEquipment.some((equipment) => {
      const code = /\b[A-Z]{2,5}-\d{3}\b/i.exec(equipment)?.[0]
      if (code && code.toLowerCase() === asset.id.toLowerCase()) return true
      const equipmentName = equipment.split('·')[0].trim().toLowerCase()
      const assetName = asset.name.trim().toLowerCase()
      return equipmentName.length >= 5 && (equipmentName.includes(assetName) || assetName.includes(equipmentName))
    }))
    .map((asset) => asset.id))
}

export function getAssetHealthCategory(asset, needsInspectionIds) {
  if (asset.status === 'Out of Service') return 'Out of Service'
  if (asset.status === 'Under Maintenance') return 'Under Maintenance'
  if (needsInspectionIds.has(asset.id)) return 'Needs Inspection'
  if (asset.status === 'Available') return 'Operational'
  return null
}

export function getEquipmentHealthBreakdown(assets, schedules) {
  const needsInspectionIds = getAssetsNeedingInspection(assets, schedules)
  const counts = Object.fromEntries(equipmentHealthCategories.map(({ label }) => [label, 0]))

  assets.forEach((asset) => {
    const category = getAssetHealthCategory(asset, needsInspectionIds)
    if (category) counts[category] += 1
  })

  return equipmentHealthCategories.map((category) => ({
    ...category,
    count: counts[category.label],
  }))
}
