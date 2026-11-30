export function dateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDate(value, options = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) {
  return parseDate(value).toLocaleDateString('en-US', options)
}

export function isPastDate(dateValue) {
  if (typeof dateValue !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) return false

  const [year, month, day] = dateValue.split('-').map(Number)
  const selectedMidnight = new Date(year, month - 1, day)
  if (dateKey(selectedMidnight) !== dateValue) return false
  selectedMidnight.setHours(0, 0, 0, 0)

  const now = new Date()
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return selectedMidnight < todayMidnight
}

export function addMonthsClamped(dateValue, monthsToAdd) {
  const [year, month, day] = dateValue.split('-').map(Number)
  const targetMonthIndex = month - 1 + monthsToAdd
  const targetYear = year + Math.floor(targetMonthIndex / 12)
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate()
  return dateKey(new Date(targetYear, targetMonth, Math.min(day, lastDay)))
}

export function generateQuarterlyDates(startDate, occurrenceCount = 4) {
  return Array.from({ length: occurrenceCount }, (_, index) => addMonthsClamped(startDate, index * 3))
}

export function localDateTime(dateValue, timeValue = '00:00') {
  const [year, month, day] = dateValue.split('-').map(Number)
  const [hours, minutes] = timeValue.split(':').map(Number)
  return new Date(year, month - 1, day, hours || 0, minutes || 0, 0, 0)
}

export function isInspectionSchedule(schedule) {
  return schedule.type?.toLowerCase().includes('inspect') || schedule.frequency === 'quarterly'
}
