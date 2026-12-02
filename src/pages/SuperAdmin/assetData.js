import { initialDepartments, initialEquipment } from './adminData.jsx'

const STORAGE_KEY = 'cems-admin-equipment'

export function readEquipment() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(saved)) throw new Error('Saved equipment is not in the expected format.')
    const savedById = new Map(saved.map((asset) => [asset.id, asset]))
    const seedIds = new Set(initialEquipment.map((asset) => asset.id))
    const customAssets = saved.filter((asset) => !seedIds.has(asset.id))
    const seededAssets = initialEquipment.map((asset) => ({
      ...asset,
      ...savedById.get(asset.id),
    }))
    return [...seededAssets, ...customAssets]
  } catch (error) {
    console.error('Unable to read saved equipment.', error)
    return initialEquipment
  }
}

export function saveEquipment(assets) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(assets))
}

export function getAssetDepartment(asset, departments = initialDepartments) {
  const department = String(asset.department || '').trim().toUpperCase()
  if (department) {
    const matchedDepartment = departments.find(({ code, name }) => (
      department === code.toUpperCase() || department === name.toUpperCase()
    ))
    return matchedDepartment?.code || department
  }

  const location = String(asset.location || '').toUpperCase()
  const matchedDepartment = departments.find(({ code, name }) => (
    location.includes(code.toUpperCase()) || location.includes(name.toUpperCase())
  ))
  if (matchedDepartment) return matchedDepartment.code
  if (location.includes('BSIT') || location.includes('COMPUTER LABORATORY')) return 'COTE'
  return ''
}
