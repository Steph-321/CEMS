import { initialDepartments } from './adminData.jsx'

const STORAGE_KEY = 'cems-departments'

export function readDepartments() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(saved)) throw new Error('Saved departments are not in the expected format.')
    if (saved.length === 0) return initialDepartments
    const savedById = new Map(saved.map((department) => [department.id, department]))
    const seedIds = new Set(initialDepartments.map((department) => department.id))
    const custom = saved.filter((department) => !seedIds.has(department.id))
    const seeds = initialDepartments.map((department) => ({
      ...department,
      ...savedById.get(department.id),
    }))
    return [...seeds, ...custom]
  } catch (error) {
    console.error('Unable to read saved departments.', error)
    return initialDepartments
  }
}

export function saveDepartments(departments) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(departments))
}

export function assignDepartmentHeadIfUnassigned(code, headName) {
  const departments = readDepartments()
  const department = departments.find((item) => item.code === code)
  if (!department) return false

  const currentHead = String(department.head || '').trim()
  if (currentHead && currentHead.toLowerCase() !== 'not assigned') return false

  saveDepartments(departments.map((item) => (
    item.id === department.id ? { ...item, head: headName } : item
  )))
  return true
}
