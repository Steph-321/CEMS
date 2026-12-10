import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch } from '../../api/client.js'
import InspectionResultPanel from './InspectionResultPanel.jsx'
import { defaultSettings, loadSettings } from './systemSettings.js'
import AdminLayout from '../admin/adminLayout.jsx'
import SuperAdminLayout from '../SuperAdmin/superAdminLayout.jsx'
import StaffLayout, { StaffIcon } from '../staff/StaffLayout.jsx'
import {
  dateKey,
  formatDate,
  generateQuarterlyDates,
  isInspectionSchedule,
  isPastDate,
  parseDate,
} from '../staff/scheduler/scheduleDateUtils.js'
import {
  loadScheduleList,
  readScheduleList,
  scheduleListEvent,
  scheduleStorageKey,
} from '../staff/scheduler/scheduleNotifications.js'
import {
  canCancelSchedule,
  canCreateSchedule,
  canEditSchedule,
  canManageQuarterlySeries,
  getScheduleActor,
  getSchedulePermissions,
  useSchedulerRole,
} from '../staff/scheduler/schedulePermissions.js'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const calendarViews = ['Month', 'Week', 'Agenda']
const scheduleCategories = ['All', 'Maintenance', 'Sessions', 'Inspections']
const scheduleStatuses = ['Scheduled', 'In Progress', 'Completed']
// Links open a schedule with /…/schedule?schedule=SCH-007 and the create form with ?create=inspection.
const urlParam = (name) => new URLSearchParams(window.location.search).get(name)

function formatTime(value) {
  const [hours, minutes] = value.split(':').map(Number)
  const suffix = hours >= 12 ? 'PM' : 'AM'
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

function eventCategory(schedule) {
  if (schedule.isReport) return 'Maintenance'
  const type = schedule.type.toLowerCase()
  if (type.includes('maint') || type.includes('repair')) return 'Maintenance'
  if (type.includes('inspect')) return 'Inspections'
  return 'Sessions'
}

function eventClass(schedule) {
  if (schedule.status === 'Cancelled') return 'cancelled'
  return eventCategory(schedule).toLowerCase()
}

function getAssetCode(schedule) {
  return /\b[A-Z]{2,5}-\d{3,}(?:-\d+)?\b/.exec(schedule.equipment)?.[0] || ''
}

function getDepartmentLabel(departmentCode, departments) {
  const value = String(departmentCode || '').trim()
  if (!value) return 'Not assigned'
  const department = departments.find(({ code, name }) => (
    code.toLowerCase() === value.toLowerCase() || name.toLowerCase() === value.toLowerCase()
  ))
  return department ? `${department.code} — ${department.name}` : value
}

function getScheduleTooltip(schedule) {
  if (schedule.isReport) {
    return `${schedule.requestCode}\n${schedule.equipment}\n${schedule.department}${schedule.location ? ` · ${schedule.location}` : ''}\nReported ${formatDate(schedule.date)} at ${formatTime(schedule.start)}\nReported by ${schedule.reportedBy}\nStatus: ${schedule.status}`
  }
  return `${schedule.title}\n${formatTime(schedule.start)}–${formatTime(schedule.end)}\n${getAssetCode(schedule) || schedule.equipment}\n${schedule.location}`
}

function scheduleToDraft(schedule) {
  return {
    title: schedule.title,
    equipment: schedule.equipment,
    department: schedule.department || '',
    type: schedule.type,
    status: schedule.status,
    date: schedule.date,
    start: schedule.start,
    end: schedule.end,
    location: schedule.location,
    coordinatorUserId: schedule.assignedToUserId || '',
    description: schedule.description || '',
    maintenanceRequestId: schedule.maintenanceRequestId || null,
    scope: 'occurrence',
  }
}

function sameDepartment(first, second) {
  return String(first || '').trim().toLowerCase() === String(second || '').trim().toLowerCase()
}

function newScheduleDraft(date, department = '', coordinatorUserId = '') {
  return {
    title: '',
    equipment: '',
    department,
    type: 'Inspection appointment',
    date,
    start: '09:00',
    end: '10:00',
    location: '',
    coordinatorUserId,
    status: 'Scheduled',
    description: '',
    frequency: 'manual',
    maintenanceRequestId: null,
  }
}

function Calendar({ setPath }) {
  const { role } = useSchedulerRole()
  const actor = useMemo(() => getScheduleActor(role), [role])
  // Everyone except the SuperAdmin only sees and schedules for their own department.
  const ownDepartment = role === 'superadmin' ? '' : actor?.department || ''
  const ownCoordinatorId = role === 'staff' ? actor?.id || '' : ''
  const canSeeSchedule = (schedule) => role === 'superadmin' || sameDepartment(schedule.department, ownDepartment)
  const [assets, setAssets] = useState([])
  const [departments, setDepartments] = useState([])
  const [people, setPeople] = useState([])
  const [lookupError, setLookupError] = useState('')
  useEffect(() => {
    let active = true
    Promise.all([
      apiFetch('/equipment'),
      apiFetch('/department'),
      // Staff cannot list users; they type the coordinator name instead.
      role === 'staff' ? Promise.resolve([]) : apiFetch('/users').catch(() => []),
    ]).then(([equipment, departmentRows, users]) => {
      if (!active) return
      setAssets(equipment.filter((item) => !item.isArchived && item.availabilityStatus !== 'Retired'))
      setDepartments(departmentRows.map((department) => ({ ...department, status: department.isActive && !department.isArchived ? 'Active' : 'Inactive' })))
      setPeople(users)
    }).catch((error) => active && setLookupError(`Equipment and departments could not be loaded: ${error.message}`))
    return () => { active = false }
  }, [role])
  const activeDepartments = useMemo(
    () => departments.filter((department) => department.status === 'Active'
      && (role === 'superadmin' || sameDepartment(department.code, ownDepartment))),
    [departments, role, ownDepartment],
  )
  const [schedules, setSchedules] = useState(() => readScheduleList(true))
  const [focusedScheduleIdOnMount] = useState(() => urlParam('schedule'))
  const focusedScheduleOnMount = schedules.find((schedule) => schedule.id === focusedScheduleIdOnMount)
  const [createInspectionOnMount] = useState(() => !focusedScheduleIdOnMount && urlParam('create') === 'inspection')
  // The schedule list may arrive after the first render (nothing cached yet); open the linked schedule then.
  const [pendingFocusId, setPendingFocusId] = useState(() => (focusedScheduleOnMount ? null : focusedScheduleIdOnMount))
  const initialCalendarDate = focusedScheduleOnMount?.date || dateKey(new Date())
  const [view, setView] = useState(() => (window.matchMedia('(max-width: 600px)').matches ? 'Agenda' : 'Month'))
  const todayIsoString = dateKey(new Date())
  const [month, setMonth] = useState(() => {
    const seedDate = parseDate(initialCalendarDate)
    return new Date(seedDate.getFullYear(), seedDate.getMonth(), 1)
  })
  const [selectedDate, setSelectedDate] = useState(initialCalendarDate)
  const [mode, setMode] = useState(createInspectionOnMount ? 'form' : 'calendar')
  const [draft, setDraft] = useState(() => createInspectionOnMount ? newScheduleDraft(initialCalendarDate, ownDepartment, ownCoordinatorId) : null)
  const [formError, setFormError] = useState('')
  const [pastDateWarning, setPastDateWarning] = useState(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [savedSchedule, setSavedSchedule] = useState(null)
  const [selectedScheduleId, setSelectedScheduleId] = useState(focusedScheduleOnMount?.id || null)
  const [scheduleDraft, setScheduleDraft] = useState(() => focusedScheduleOnMount ? scheduleToDraft(focusedScheduleOnMount) : null)
  const [scheduleError, setScheduleError] = useState('')
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelScope, setCancelScope] = useState('occurrence')
  const [archiveTarget, setArchiveTarget] = useState(null)
  const [archiveScope, setArchiveScope] = useState('occurrence')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [scheduleToast, setScheduleToast] = useState('')
  const [quarterlyOccurrenceCount, setQuarterlyOccurrenceCount] = useState(defaultSettings.quarterlyOccurrences)
  const [quarterlyRuleOpen, setQuarterlyRuleOpen] = useState(false)
  const [quarterlyRuleDraft, setQuarterlyRuleDraft] = useState(quarterlyOccurrenceCount)
  const [quarterlyRuleError, setQuarterlyRuleError] = useState('')

  // A notification clicked while already on the calendar only changes ?schedule=, so watch it after mount too.
  const linkedScheduleId = urlParam('schedule')
  const [seenLinkedScheduleId, setSeenLinkedScheduleId] = useState(focusedScheduleIdOnMount)
  if (linkedScheduleId !== seenLinkedScheduleId) {
    setSeenLinkedScheduleId(linkedScheduleId)
    if (linkedScheduleId) setPendingFocusId(linkedScheduleId)
  }

  if (pendingFocusId) {
    const target = schedules.find((schedule) => schedule.id === pendingFocusId)
    if (target) {
      setPendingFocusId(null)
      setSelectedDate(target.date)
      const targetDate = parseDate(target.date)
      setMonth(new Date(targetDate.getFullYear(), targetDate.getMonth(), 1))
      setSelectedScheduleId(target.id)
      setScheduleDraft(scheduleToDraft(target))
    }
  }
  const selectedSchedule = schedules.find((schedule) => schedule.id === selectedScheduleId && canSeeSchedule(schedule))
  const canRecordSelectedResult = Boolean(selectedSchedule && actor && (role === 'admin'
    || (role === 'staff' && [selectedSchedule.assignedToUserId, selectedSchedule.createdByUserId].includes(String(actor.id)))))
  useEffect(() => {
    if (!selectedScheduleId) return undefined
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
    }
  }, [selectedScheduleId])
  const selectedDepartment = selectedSchedule
    ? getDepartmentLabel(selectedSchedule.department, departments)
    : ''
  const canCreate = canCreateSchedule(role, 'Inspection appointment')
  const canManageQuarterlyRules = getSchedulePermissions(role).canManageQuarterlyRules
  const canEditSelected = selectedSchedule && canEditSchedule(role, selectedSchedule, actor)
  const canCancelSelected = selectedSchedule && canCancelSchedule(role, selectedSchedule, actor)
  const canUpdateSelectedStatus = selectedSchedule
    && getSchedulePermissions(role, selectedSchedule, actor).canUpdateStatus
  const assetLabel = (asset) => `${asset.equipmentName} · ${asset.assetCode}`
  // Options come from the database; the schedule's saved value is kept so older schedules still show it.
  const withCurrent = (options, current) => [...new Set([current, ...options].filter(Boolean))]
  const draftAssets = assets.filter((asset) => !draft?.department || sameDepartment(asset.departmentCode, draft.department))
  const equipmentOptions = draftAssets.map(assetLabel)
  const locationOptions = [...new Set(assets.map((asset) => asset.location).filter(Boolean))].sort()
  // Coordinators are technicians only (the field is the assigned Staff user). Staff can only pick themselves.
  const coordinatorOptions = role === 'staff'
    ? (actor ? [{ id: String(actor.id), name: actor.name }] : [])
    : people
      .filter((person) => person.role === 'Staff' && person.accountStatus !== 'Deactivated'
        && (!draft?.department || sameDepartment(person.departmentCode, draft.department)))
      .map((person) => ({ id: String(person.userId), name: person.fullName }))
  const monthLabel = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const filteredSchedules = useMemo(() => {
    const query = search.trim().toLowerCase()
    return schedules
      .filter((schedule) => {
        if (schedule.archived || !canSeeSchedule(schedule)) return false
        const matchesCategory = categoryFilter === 'All' || eventCategory(schedule) === categoryFilter
        const matchesSearch = !query || [
          schedule.title,
          schedule.equipment,
          getAssetCode(schedule),
          schedule.location,
          schedule.requestCode,
          schedule.reportedBy,
        ].some((value) => value?.toLowerCase().includes(query))
        return matchesCategory && matchesSearch
      })
      .sort((first, second) => first.date.localeCompare(second.date) || first.start.localeCompare(second.start))
  }, [schedules, search, categoryFilter, role, ownDepartment]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadScheduleList().catch((error) => setScheduleToast(`Schedules could not be loaded: ${error.message}`))
  }, [])

  useEffect(() => {
    const syncSchedules = (event) => {
      setSchedules(Array.isArray(event.detail?.schedules) ? event.detail.schedules : readScheduleList(true))
    }
    const onStorage = (event) => {
      if (event.key === scheduleStorageKey) setSchedules(readScheduleList(true))
    }
    window.addEventListener(scheduleListEvent, syncSchedules)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(scheduleListEvent, syncSchedules)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  useEffect(() => {
    let active = true
    loadSettings()
      .then((settings) => {
        if (!active) return
        setQuarterlyOccurrenceCount(settings.quarterlyOccurrences)
        setQuarterlyRuleDraft(settings.quarterlyOccurrences)
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!scheduleToast) return undefined
    const timeout = window.setTimeout(() => setScheduleToast(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [scheduleToast])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      if (pastDateWarning) {
        setPastDateWarning(null)
      } else if (cancelTarget) {
        setCancelTarget(null)
      } else if (archiveTarget) {
        setArchiveTarget(null)
      } else if (quarterlyRuleOpen) {
        setQuarterlyRuleOpen(false)
      } else if (selectedScheduleId) {
        setSelectedScheduleId(null)
        setScheduleDraft(null)
      } else if (mode === 'form') {
        setConfirmDiscard(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pastDateWarning, cancelTarget, archiveTarget, quarterlyRuleOpen, selectedScheduleId, mode])

  const monthCells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const offset = (first.getDay() + 6) % 7
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const cellCount = Math.ceil((offset + daysInMonth) / 7) * 7
    return Array.from({ length: cellCount }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - offset + 1))
  }, [month])

  const eventsByDate = useMemo(() => filteredSchedules.reduce((result, schedule) => {
    if (!result[schedule.date]) result[schedule.date] = []
    result[schedule.date].push(schedule)
    return result
  }, {}), [filteredSchedules])

  const selectedEvents = eventsByDate[selectedDate] || []
  const monthEvents = filteredSchedules
    .filter((schedule) => {
      const eventDate = parseDate(schedule.date)
      return eventDate.getFullYear() === month.getFullYear() && eventDate.getMonth() === month.getMonth()
    })
    .sort((first, second) => first.date.localeCompare(second.date) || first.start.localeCompare(second.start))

  const agendaGroups = monthEvents.reduce((result, schedule) => {
    if (!result[schedule.date]) result[schedule.date] = []
    result[schedule.date].push(schedule)
    return result
  }, {})

  const weekDays = useMemo(() => {
    const anchor = parseDate(selectedDate)
    const monday = new Date(anchor)
    monday.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7))
    return Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index))
  }, [selectedDate])

  const navigateMonth = (amount) => {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + amount, 1)
    const currentDay = parseDate(selectedDate).getDate()
    const nextDay = Math.min(currentDay, new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate())
    setMonth(nextMonth)
    setSelectedDate(dateKey(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), nextDay)))
  }

  const goToToday = () => {
    const today = new Date()
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
    setSelectedDate(dateKey(today))
  }

  const selectDate = (date) => {
    setSelectedDate(dateKey(date))
    if (date.getMonth() !== month.getMonth() || date.getFullYear() !== month.getFullYear()) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
    }
  }

  // Past days have no add buttons; the header "New schedule" button starts on today when a past day is selected.
  const startCreate = (date = selectedDate) => {
    const today = dateKey(new Date())
    setSelectedScheduleId(null)
    setScheduleDraft(null)
    setDraft(newScheduleDraft(!date || isPastDate(date) ? today : date, ownDepartment, ownCoordinatorId))
    setFormError('')
    setScheduleError('')
    setMode('form')
  }

  const startReportSchedule = (report, type) => {
    const today = dateKey(new Date())
    setSelectedScheduleId(null)
    setScheduleDraft(null)
    setDraft({
      ...newScheduleDraft(today, report.department, actor?.id || ''),
      title: `${type === 'Maintenance' ? 'Repair' : 'Inspection'} · ${report.requestCode}`,
      equipment: report.equipment,
      type,
      date: today,
      location: report.location || '',
      description: `${report.requestCode}: ${report.description}`,
      maintenanceRequestId: report.requestId,
    })
    setFormError('')
    setScheduleError('')
    setMode('form')
  }

  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }))
    setFormError('')
  }

  // Picking equipment fills in its department and room from the database record.
  const updateDraftEquipment = (value) => {
    const asset = assets.find((item) => assetLabel(item) === value)
    setDraft((current) => ({
      ...current,
      equipment: value,
      ...(asset ? { department: asset.departmentCode, location: asset.location || current.location } : {}),
    }))
    setFormError('')
  }

  const updateDraftDate = (dateValue) => {
    updateDraft('date', dateValue)
    if (isPastDate(dateValue)) setPastDateWarning(dateValue)
  }

  // Form fields → the API's ScheduleInput. The equipment label maps back to its database id.
  const toScheduleInput = (fields, schedule = null) => ({
    equipmentId: assets.find((asset) => assetLabel(asset) === fields.equipment)?.equipmentId
      ?? (schedule?.equipment === fields.equipment ? schedule.equipmentId : 0),
    maintenanceRequestId: Number(fields.maintenanceRequestId) || null,
    coordinatorUserId: Number(fields.coordinatorUserId) || 0,
    title: fields.title,
    type: fields.type,
    status: fields.status,
    date: fields.date,
    start: fields.start,
    end: fields.end,
    location: fields.location,
    description: fields.description,
  })

  const saveSchedule = async (event) => {
    event.preventDefault()
    if (isPastDate(draft.date)) {
      setPastDateWarning(draft.date)
      return
    }
    if (!canCreateSchedule(role, draft.type, draft.frequency)) {
      setFormError(role === 'viewer'
        ? 'Viewers cannot create schedules.'
        : 'Staff can create manual inspections only.')
      return
    }
    if (draft.end <= draft.start) {
      setFormError('End time must be later than start time.')
      return
    }
    if (role !== 'superadmin' && !sameDepartment(draft.department, ownDepartment)) {
      setFormError('You can only create schedules for your own department.')
      return
    }

    const isQuarterly = isInspectionSchedule(draft) && draft.frequency === 'quarterly'
    if (isQuarterly && !canManageQuarterlySeries(role)) {
      setFormError('Only admins can create quarterly inspection series.')
      return
    }
    const occurrenceDates = isQuarterly
      ? generateQuarterlyDates(draft.date, quarterlyOccurrenceCount)
      : [draft.date]
    let createdSchedules
    try {
      createdSchedules = await apiFetch('/equipmentschedule', {
        method: 'POST',
        body: { ...toScheduleInput(draft), seriesDates: occurrenceDates.slice(1) },
      })
      await loadScheduleList()
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : 'Schedule could not be saved.')
      return
    }
    const saved = createdSchedules[0]
    setSelectedDate(saved.date)
    const savedDate = parseDate(saved.date)
    setMonth(new Date(savedDate.getFullYear(), savedDate.getMonth(), 1))
    setSavedSchedule({ ...saved, occurrenceCount: createdSchedules.length })
    setDraft(null)
    setMode('calendar')
  }

  const discardDraft = () => {
    setConfirmDiscard(false)
    setPastDateWarning(null)
    setDraft(null)
    setFormError('')
    setMode('calendar')
  }

  const setDraftDateToToday = () => {
    const today = dateKey(new Date())
    setDraft((current) => current ? { ...current, date: today } : current)
    setScheduleDraft((current) => current ? { ...current, date: today } : current)
    setPastDateWarning(null)
    setFormError('')
  }

  const openSchedule = (schedule) => {
    setSelectedScheduleId(schedule.id)
    setScheduleDraft(scheduleToDraft(schedule))
    setScheduleError('')
  }

  const openReport = (report) => {
    setSelectedScheduleId(report.id)
    setScheduleDraft(null)
    setScheduleError('')
  }

  const openEvent = (event) => {
    if (event.isReport) openReport(event)
    else openSchedule(event)
  }

  const openReportSchedule = (report) => {
    if (report.scheduledScheduleId) {
      const linkedSchedule = schedules.find((schedule) => schedule.scheduleId === report.scheduledScheduleId)
      if (linkedSchedule) {
        openSchedule(linkedSchedule)
      } else {
        setScheduleError('The linked appointment could not be loaded. Refresh the calendar and try again.')
      }
      return
    }
    startReportSchedule(report, 'Inspection')
  }

  const saveScheduleDetails = async (event) => {
    event.preventDefault()
    if (!selectedSchedule || !scheduleDraft) return
    if (!canEditSelected && !canUpdateSelectedStatus) {
      setScheduleError('You can only edit schedules you created or are assigned to.')
      return
    }
    if (canEditSelected && scheduleDraft.date !== selectedSchedule.date && isPastDate(scheduleDraft.date)) {
      setPastDateWarning(scheduleDraft.date)
      return
    }
    if (canEditSelected && scheduleDraft.end <= scheduleDraft.start) {
      setScheduleError('End time must be later than start time.')
      return
    }

    const { scope, ...changes } = scheduleDraft
    const futureOccurrences = canEditSelected && selectedSchedule.seriesId && scope === 'future' && canManageQuarterlySeries(role)
      ? schedules
        .filter((schedule) => schedule.seriesId === selectedSchedule.seriesId)
        .sort((first, second) => (first.occurrenceIndex ?? 0) - (second.occurrenceIndex ?? 0))
        .filter((schedule) => (schedule.occurrenceIndex ?? 0) >= (selectedSchedule.occurrenceIndex ?? 0))
      : [selectedSchedule]
    const updatedDates = canEditSelected && scope === 'future' && futureOccurrences.length > 1
      ? generateQuarterlyDates(scheduleDraft.date, futureOccurrences.length)
      : [scheduleDraft.date]
    let updatedSchedule
    try {
      // Each occurrence keeps its own status; only the opened one takes the status change.
      for (const [index, occurrence] of futureOccurrences.entries()) {
        const fields = canEditSelected ? { ...changes, date: updatedDates[index] ?? occurrence.date } : scheduleToDraft(occurrence)
        const status = occurrence.id === selectedSchedule.id && canUpdateSelectedStatus ? changes.status : occurrence.status
        const saved = await apiFetch(`/equipmentschedule/${occurrence.scheduleId}`, {
          method: 'PUT',
          body: { ...toScheduleInput(fields, occurrence), status },
        })
        if (occurrence.id === selectedSchedule.id) updatedSchedule = saved
      }
      await loadScheduleList()
    } catch (saveError) {
      setScheduleError(saveError instanceof Error ? saveError.message : 'Schedule could not be updated.')
      return
    }

    setSelectedDate(updatedSchedule.date)
    const updatedDate = parseDate(updatedSchedule.date)
    setMonth(new Date(updatedDate.getFullYear(), updatedDate.getMonth(), 1))
    setScheduleToast(`${updatedSchedule.title} updated · ${updatedSchedule.status}`)
    setSelectedScheduleId(null)
    setScheduleDraft(null)
    setScheduleError('')
  }

  const requestCancelSchedule = (schedule) => {
    if (!canCancelSchedule(role, schedule, actor)) {
      setScheduleError('You can only cancel schedules you created or are assigned to.')
      return
    }
    setCancelTarget(schedule)
    setCancelScope('occurrence')
  }

  const requestArchiveSchedule = (schedule) => {
    if (!canCancelSchedule(role, schedule, actor)) {
      setScheduleError('You can only archive schedules you created.')
      return
    }
    setScheduleError('')
    setArchiveTarget(schedule)
    setArchiveScope('occurrence')
  }

  const confirmArchiveSchedule = async () => {
    if (!archiveTarget) return
    if (!canCancelSchedule(role, archiveTarget, actor)) {
      setScheduleError('You can only archive schedules you created.')
      return
    }
    const targets = archiveTarget.seriesId && archiveScope === 'series' && canManageQuarterlySeries(role)
      ? schedules.filter((schedule) => schedule.seriesId === archiveTarget.seriesId)
      : [archiveTarget]
    try {
      // Archive instead of delete: the record stays in the database but is hidden from the calendar.
      for (const target of targets) await apiFetch(`/equipmentschedule/${target.scheduleId}/archive`, { method: 'PATCH' })
      await loadScheduleList()
    } catch (saveError) {
      setScheduleError(saveError instanceof Error ? saveError.message : 'Schedule could not be archived.')
      setArchiveTarget(null)
      return
    }
    setArchiveTarget(null)
    setSelectedScheduleId(null)
    setScheduleDraft(null)
    setScheduleError('')
    setScheduleToast(`${targets.length} schedule${targets.length === 1 ? '' : 's'} archived.`)
  }

  const confirmCancelSchedule = async () => {
    if (!cancelTarget) return
    const targets = cancelTarget.seriesId && cancelScope === 'future' && canManageQuarterlySeries(role)
      ? schedules
        .filter((schedule) => schedule.seriesId === cancelTarget.seriesId)
        .filter((schedule) => (schedule.occurrenceIndex ?? 0) >= (cancelTarget.occurrenceIndex ?? 0))
      : [cancelTarget]
    try {
      for (const target of targets) await apiFetch(`/equipmentschedule/${target.scheduleId}/cancel`, { method: 'PATCH', body: {} })
      await loadScheduleList()
    } catch (saveError) {
      setScheduleError(saveError instanceof Error ? saveError.message : 'Schedule could not be canceled.')
      setCancelTarget(null)
      return
    }
    setCancelTarget(null)
    setSelectedScheduleId(null)
    setScheduleDraft(null)
    setScheduleError('')
  }

  const updateScheduleDraft = (field, value) => {
    setScheduleDraft((current) => ({ ...current, [field]: value }))
    setScheduleError('')
  }

  useEffect(() => {
    const onCalendarFocus = (event) => {
      const focusedSchedule = schedules.find((schedule) => schedule.id === event.detail?.scheduleId)
      if (!focusedSchedule) return
      setMode('calendar')
      setSelectedDate(focusedSchedule.date)
      const focusedDate = parseDate(focusedSchedule.date)
      setMonth(new Date(focusedDate.getFullYear(), focusedDate.getMonth(), 1))
      setSelectedScheduleId(focusedSchedule.id)
      setScheduleDraft(scheduleToDraft(focusedSchedule))
      setScheduleError('')
    }
    window.addEventListener('cems-calendar-focus-schedule', onCalendarFocus)
    return () => window.removeEventListener('cems-calendar-focus-schedule', onCalendarFocus)
  }, [schedules])

  const viewScheduleAsset = (schedule) => {
    const assetCode = getAssetCode(schedule)
    const equipmentName = schedule.equipment.split('·')[0].trim().toLowerCase()
    const asset = assets.find((item) => item.assetCode === assetCode)
      || assets.find((item) => equipmentName && (
        item.equipmentName.toLowerCase().includes(equipmentName) || equipmentName.includes(item.equipmentName.toLowerCase())
      ))
    const assetId = asset?.assetCode || assetCode
    const destination = role === 'staff'
      ? assetId ? `/staff/inventory/${assetId}` : '/staff/inventory'
      : role === 'superadmin' ? '/superadmin/equipment' : '/admin/equipment'
    window.history.pushState({}, '', destination)
    setPath(destination)
  }

  // Stored in the database settings (SuperAdmin only), so every department's new series use the same count.
  const saveQuarterlyRule = async (event) => {
    event.preventDefault()
    try {
      const current = await loadSettings(true)
      const saved = await apiFetch('/settings', { method: 'PUT', body: { ...current, quarterlyOccurrences: quarterlyRuleDraft } })
      await loadSettings(true)
      setQuarterlyOccurrenceCount(saved.quarterlyOccurrences)
      setQuarterlyRuleOpen(false)
      setQuarterlyRuleError('')
    } catch (error) {
      setQuarterlyRuleError(error instanceof Error ? error.message : 'Quarterly rules could not be saved.')
    }
  }

  const afterResultRecorded = async (message) => {
    await loadScheduleList()
    setScheduleToast(message)
  }
  const viewInspectionResult = role === 'staff' ? null : (inspectionId) => {
    const destination = `/${role === 'superadmin' ? 'superadmin' : 'admin'}/inspections?inspection=${inspectionId}`
    window.history.pushState({}, '', destination)
    setPath(destination)
  }

  const Layout = role === 'superadmin' ? SuperAdminLayout : role === 'admin' ? AdminLayout : StaffLayout
  const layoutProps = role === 'staff'
    ? { activePath: 'calendar' }
    : { active: 'schedule', title: 'Equipment Calendar' }

  return (
    <Layout setPath={setPath} {...layoutProps}>
      {mode === 'calendar' && (
        <div className="staff-schedule-page">
          <div className="staff-view-heading">
            <div><span className="staff-eyebrow">PLAN AHEAD</span><h1>Calendar</h1><p>Keep an eye on equipment events.</p></div>
            {canCreate ? (
              <button type="button" className="staff-schedule-create-button" onClick={() => startCreate()}>
                <span aria-hidden="true">+</span> New schedule
              </button>
            ) : (
              <button type="button" className="staff-schedule-create-button" disabled title="Your role cannot create this schedule type">
                <span aria-hidden="true">+</span> New schedule
              </button>
            )}
            {canManageQuarterlyRules && (
              <button type="button" className="staff-schedule-create-button" onClick={() => setQuarterlyRuleOpen(true)}>
                Quarterly rules
              </button>
            )}
          </div>

          <div className="staff-schedule-layout">
            <section className="staff-schedule-calendar">
              <div className="staff-schedule-calendar-toolbar">
                <div className="staff-schedule-month-controls">
                  <button type="button" aria-label="Previous month" onClick={() => navigateMonth(-1)}>‹</button>
                  <h2>{monthLabel}</h2>
                  <button type="button" aria-label="Next month" onClick={() => navigateMonth(1)}>›</button>
                </div>
                <div className="staff-schedule-view-controls">
                  <button type="button" className="staff-schedule-today" onClick={goToToday}>Today</button>
                  <div className="staff-schedule-view-switch" role="group" aria-label="Calendar view">
                    {calendarViews.map((calendarView) => (
                      <button
                        type="button"
                        key={calendarView}
                        className={view === calendarView ? 'active' : ''}
                        aria-pressed={view === calendarView}
                        onClick={() => setView(calendarView)}
                      >
                        {calendarView}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="staff-schedule-filter-bar">
                <label className="staff-schedule-search">
                  <StaffIcon name="search" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    aria-label="Search schedules by equipment name, equipment code, or room"
                    placeholder="Search equipment name, code, or room"
                  />
                </label>
                <div className="staff-schedule-category-filters" role="group" aria-label="Filter schedules by category">
                  {scheduleCategories.map((category) => (
                    <button
                      type="button"
                      key={category}
                      className={`staff-schedule-category-pill ${category.toLowerCase()}${categoryFilter === category ? ' active' : ''}`}
                      aria-pressed={categoryFilter === category}
                      onClick={() => setCategoryFilter(category)}
                    >
                      {category !== 'All' && <i aria-hidden="true" />}
                      {category}
                    </button>
                  ))}
                </div>
              </div>

              {view === 'Month' && (
                <div className="staff-schedule-month-grid" key={monthLabel} aria-label={`${monthLabel} calendar`}>
                  {weekdays.map((weekday) => <span className="staff-schedule-weekday" key={weekday}>{weekday}</span>)}
                  {monthCells.map((date) => {
                    const key = dateKey(date)
                    const dayEvents = eventsByDate[key] || []
                    const isCurrentMonth = date.getMonth() === month.getMonth()
                    const isToday = dateKey(new Date()) === key
                    const dayClasses = [
                      'staff-schedule-day',
                      !isCurrentMonth && 'outside',
                      selectedDate === key && 'selected',
                      isToday && 'today',
                    ].filter(Boolean).join(' ')

                    return (
                      <div className={dayClasses} key={key} onDoubleClick={() => canCreate && !isPastDate(key) && startCreate(key)}>
                        <button
                          type="button"
                          className="staff-schedule-day-select"
                          aria-label={`Select ${formatDate(key)}${dayEvents.length ? `, ${dayEvents.length} events` : ''}`}
                          aria-pressed={selectedDate === key}
                          aria-current={isToday ? 'date' : undefined}
                          onClick={() => selectDate(date)}
                        >
                          <span className="staff-schedule-day-number">{date.getDate()}</span>
                        </button>
                        {canCreate && !isPastDate(key) && (
                          <button
                            type="button"
                            className="staff-schedule-day-add"
                            aria-label={`Add schedule for ${formatDate(key)}`}
                            title="Add schedule"
                            onClick={() => startCreate(key)}
                          >
                            +
                          </button>
                        )}
                        <span className="staff-schedule-day-events">
                          {dayEvents.slice(0, 3).map((schedule) => (
                            <button
                              type="button"
                              className={`staff-schedule-day-event ${eventClass(schedule)}`}
                              key={schedule.id}
                              title={getScheduleTooltip(schedule)}
                              aria-label={getScheduleTooltip(schedule)}
                              data-tooltip={getScheduleTooltip(schedule)}
                              onClick={() => openEvent(schedule)}
                              onDoubleClick={(event) => event.stopPropagation()}
                            >
                              {schedule.title}
                            </button>
                          ))}
                          {dayEvents.length > 3 && (
                            <button type="button" className="staff-schedule-day-more" onClick={() => selectDate(date)}>
                              +{dayEvents.length - 3} more
                            </button>
                          )}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}

              {view === 'Week' && (
                <div className="staff-schedule-week-grid" key={dateKey(weekDays[0])}>
                  {weekDays.map((date) => {
                    const key = dateKey(date)
                    const dayEvents = eventsByDate[key] || []
                    return (
                      <section className="staff-schedule-week-day" key={key}>
                        <button type="button" className={selectedDate === key ? 'active' : ''} onClick={() => selectDate(date)}>
                          <span>{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                          <strong>{date.getDate()}</strong>
                        </button>
                        <div className="staff-schedule-week-events">
                          {dayEvents.length ? dayEvents.map((schedule) => (
                            <button
                              type="button"
                              className={`staff-schedule-week-event ${eventClass(schedule)}`}
                              key={schedule.id}
                              title={getScheduleTooltip(schedule)}
                              onClick={() => openEvent(schedule)}
                            >
                              <strong>{schedule.title}</strong>
                              <span>{formatTime(schedule.start)}</span>
                            </button>
                          )) : <span className="staff-schedule-week-empty">No events</span>}
                        </div>
                      </section>
                    )
                  })}
                </div>
              )}

              {view === 'Agenda' && (
                <div className="staff-schedule-agenda-list">
                  {Object.entries(agendaGroups).length ? Object.entries(agendaGroups).map(([date, daySchedules]) => (
                    <section className="staff-schedule-agenda-day" key={date}>
                      <button type="button" className="staff-schedule-agenda-date" onClick={() => selectDate(parseDate(date))}>
                        <span>{formatDate(date, { weekday: 'long' })}</span>
                        <strong>{formatDate(date, { month: 'long', day: 'numeric', year: 'numeric' })}</strong>
                      </button>
                      {daySchedules.map((schedule) => (
                        <ScheduleCard
                          key={schedule.id}
                          schedule={schedule}
                          departmentLabel={getDepartmentLabel(schedule.department, departments)}
                          onClick={() => openEvent(schedule)}
                        />
                      ))}
                    </section>
                  )) : <EmptyScheduleMessage message="No schedules match these filters." />}
                </div>
              )}
            </section>

            <aside className="staff-schedule-selected-agenda" aria-live="polite">
              <div className="staff-schedule-agenda-heading">
                <div><span>DAILY AGENDA</span><h2>{formatDate(selectedDate)}</h2></div>
                <span className="staff-schedule-event-count">{selectedEvents.length} {selectedEvents.length === 1 ? 'event' : 'events'}</span>
              </div>
              {selectedEvents.length ? selectedEvents.map((schedule) => (
                <ScheduleCard
                  key={schedule.id}
                  schedule={schedule}
                  departmentLabel={getDepartmentLabel(schedule.department, departments)}
                  onClick={() => openEvent(schedule)}
                />
              )) : (
                <div className="staff-schedule-empty">
                  <span className="staff-schedule-empty-icon"><StaffIcon name="calendar" /></span>
                  <strong>{search || categoryFilter !== 'All' ? 'No matching events for this date.' : 'No schedules for this date.'}</strong>
                  {canCreate && !isPastDate(selectedDate) ? (
                    <button type="button" className="staff-schedule-empty-add" onClick={() => startCreate(selectedDate)}>
                      + Add event for {formatDate(selectedDate, { month: 'short', day: 'numeric' })}
                    </button>
                  ) : !canCreate && <span className="staff-schedule-permission-note" title="Viewer access is read-only">Read-only calendar</span>}
                </div>
              )}
            </aside>
          </div>

          {selectedSchedule && (scheduleDraft || selectedSchedule.isReport) && createPortal(
            <div className="staff-schedule-drawer-scrim" role="presentation" onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setSelectedScheduleId(null)
                setScheduleDraft(null)
              }
            }}>
              <aside className="staff-schedule-drawer" role="dialog" aria-modal="true" aria-labelledby="staff-schedule-drawer-title">
                <div className="staff-schedule-drawer-header">
                  <span className={`staff-schedule-category-mark ${eventCategory(selectedSchedule).toLowerCase()}`} />
                  <span>{eventCategory(selectedSchedule)} · {selectedSchedule.id}</span>
                  <button
                    type="button"
                    className="staff-repair-modal-close"
                    aria-label="Close event details"
                    onClick={() => { setSelectedScheduleId(null); setScheduleDraft(null) }}
                  >
                    ×
                  </button>
                </div>
                <h2 id="staff-schedule-drawer-title">{selectedSchedule.title}</h2>
                <p className="staff-schedule-drawer-equipment">{selectedSchedule.equipment}</p>
                {selectedSchedule.isReport ? (
                  <>
                    <dl className="staff-schedule-drawer-details">
                      <div><dt>Reported</dt><dd>{formatDate(selectedSchedule.date, { month: 'long', day: 'numeric', year: 'numeric' })} at {formatTime(selectedSchedule.start)}</dd></div>
                      <div><dt>Reported by</dt><dd>{selectedSchedule.reportedBy}</dd></div>
                      <div><dt>Status</dt><dd>{selectedSchedule.status}</dd></div>
                      <div><dt>Issue</dt><dd>{selectedSchedule.issueCategory} · {selectedSchedule.severity}</dd></div>
                      <div><dt>Room</dt><dd>{selectedSchedule.location || 'Not recorded'}</dd></div>
                      <div className="staff-schedule-drawer-detail-wide"><dt>Department</dt><dd>{selectedDepartment}</dd></div>
                    </dl>
                    <p className="staff-schedule-drawer-description">{selectedSchedule.description}</p>
                    {selectedSchedule.scheduledDate && (
                      <p className="staff-schedule-drawer-description">
                        {selectedSchedule.scheduledType === 'Maintenance' ? 'Repair' : selectedSchedule.scheduledType} scheduled for{' '}
                        {formatDate(selectedSchedule.scheduledDate, { month: 'long', day: 'numeric', year: 'numeric' })}
                        {selectedSchedule.scheduledStart ? ` at ${formatTime(selectedSchedule.scheduledStart)}` : ''}
                        {selectedSchedule.scheduledStatus ? ` · ${selectedSchedule.scheduledStatus}` : ''}
                      </p>
                    )}
                    {selectedSchedule.scheduleNotes && (
                      <p className="staff-schedule-drawer-description">{selectedSchedule.scheduleNotes}</p>
                    )}
                    {scheduleError && <p className="staff-schedule-form-error" role="alert">{scheduleError}</p>}
                    {['admin', 'superadmin'].includes(role)
                      && !['Completed', 'Unserviceable', 'Cancelled'].includes(selectedSchedule.status)
                      && (selectedSchedule.scheduledScheduleId ? (
                        <button type="button" className="staff-schedule-submit-button" onClick={() => openReportSchedule(selectedSchedule)}>
                          Update scheduled {selectedSchedule.scheduledType === 'Maintenance' ? 'repair' : 'inspection'}
                        </button>
                      ) : (
                        <div className="staff-schedule-time-fields">
                          <button type="button" className="staff-schedule-submit-button" onClick={() => startReportSchedule(selectedSchedule, 'Inspection')}>
                            Schedule Inspection
                          </button>
                          <button type="button" className="staff-schedule-submit-button" onClick={() => startReportSchedule(selectedSchedule, 'Maintenance')}>
                            Schedule Repair
                          </button>
                        </div>
                      ))}
                    <button type="button" className="staff-schedule-view-asset" onClick={() => viewScheduleAsset(selectedSchedule)}>
                      View Equipment <span aria-hidden="true">→</span>
                    </button>
                  </>
                ) : (
                  <>
                    <dl className="staff-schedule-drawer-details">
                      <div><dt>Time</dt><dd>{formatTime(selectedSchedule.start)}–{formatTime(selectedSchedule.end)}</dd></div>
                      <div><dt>Room</dt><dd>{selectedSchedule.location}</dd></div>
                      <div className="staff-schedule-drawer-detail-wide"><dt>Department</dt><dd>{selectedDepartment}</dd></div>
                      <div className="staff-schedule-drawer-detail-wide"><dt>Coordinator</dt><dd>{selectedSchedule.coordinator || 'Not specified'}</dd></div>
                    </dl>
                    {selectedSchedule.description && <p className="staff-schedule-drawer-description">{selectedSchedule.description}</p>}
                    {selectedSchedule.isInspection && (
                      <InspectionResultPanel
                        key={selectedSchedule.id}
                        schedule={selectedSchedule}
                        canRecord={canRecordSelectedResult}
                        onRecorded={afterResultRecorded}
                        onViewResult={viewInspectionResult}
                      />
                    )}
                    <form className="staff-schedule-drawer-form" onSubmit={saveScheduleDetails}>
                  <label>Title
                    <input value={scheduleDraft.title} onChange={(event) => updateScheduleDraft('title', event.target.value)} disabled={!canEditSelected} required />
                  </label>
                  <label>Schedule type
                    <select value={scheduleDraft.type} onChange={(event) => updateScheduleDraft('type', event.target.value)} disabled={!canEditSelected}>
                      {(selectedSchedule.maintenanceRequestId
                        ? [['Inspection', 'Inspection'], ['Maintenance', 'Repair']]
                        : [['Inspection appointment', 'Inspection appointment'], ['Equipment session', 'Equipment session'], ['Maintenance', 'Maintenance'], ['Inspection', 'Inspection'], ['Appointment', 'Appointment']]
                      ).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label>Equipment
                    <select value={scheduleDraft.equipment} onChange={(event) => updateScheduleDraft('equipment', event.target.value)} disabled={!canEditSelected} required>
                      {withCurrent(assets.map(assetLabel), scheduleDraft.equipment).map((equipment) => <option key={equipment} value={equipment}>{equipment}</option>)}
                    </select>
                  </label>
                  <label>Status
                    <select value={scheduleDraft.status} onChange={(event) => updateScheduleDraft('status', event.target.value)} disabled={!canUpdateSelectedStatus}>
                      {/* An inspection becomes Completed only by recording its result above. */}
                      {[...new Set([scheduleDraft.status, ...scheduleStatuses.filter((status) => !(selectedSchedule.isInspection && status === 'Completed'))])].map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </label>
                  <label>Reschedule date
                    <input
                      type="date"
                      min={todayIsoString}
                      value={scheduleDraft.date}
                      onChange={(event) => {
                        updateScheduleDraft('date', event.target.value)
                        if (isPastDate(event.target.value)) setPastDateWarning(event.target.value)
                      }}
                      onBlur={(event) => {
                        if (isPastDate(event.currentTarget.value)) setPastDateWarning(event.currentTarget.value)
                      }}
                      disabled={!canEditSelected}
                      required
                    />
                  </label>
                  <div className="staff-schedule-time-fields">
                    <label>Start time<input type="time" value={scheduleDraft.start} onChange={(event) => updateScheduleDraft('start', event.target.value)} disabled={!canEditSelected} required /></label>
                    <label>End time<input type="time" value={scheduleDraft.end} onChange={(event) => updateScheduleDraft('end', event.target.value)} disabled={!canEditSelected} required /></label>
                  </div>
                  <label>Room
                    <select value={scheduleDraft.location} onChange={(event) => updateScheduleDraft('location', event.target.value)} disabled={!canEditSelected}>
                      {withCurrent(locationOptions, scheduleDraft.location).map((lab) => <option value={lab} key={lab}>{lab}</option>)}
                    </select>
                  </label>
                  <label className="staff-schedule-description">Notes
                    <textarea value={scheduleDraft.description} onChange={(event) => updateScheduleDraft('description', event.target.value)} disabled={!canEditSelected} rows="3" />
                  </label>
                  <label>Participant / coordinator
                    <select value={scheduleDraft.coordinatorUserId} onChange={(event) => updateScheduleDraft('coordinatorUserId', event.target.value)} disabled={!canEditSelected} required>
                      <option value="">{coordinatorOptions.length ? 'Select a technician' : 'No technicians in this department — add one in User Management'}</option>
                      {!coordinatorOptions.some(({ id }) => id === scheduleDraft.coordinatorUserId) && scheduleDraft.coordinatorUserId && (
                        <option value={scheduleDraft.coordinatorUserId}>{selectedSchedule.coordinator}</option>
                      )}
                      {coordinatorOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                  {selectedSchedule.seriesId && (
                    <label>Apply changes
                      <select value={scheduleDraft.scope} onChange={(event) => updateScheduleDraft('scope', event.target.value)} disabled={!canEditSelected}>
                        <option value="occurrence">This occurrence only</option>
                        {canManageQuarterlySeries(role) && <option value="future">This and future occurrences in the series</option>}
                      </select>
                    </label>
                  )}
                  {scheduleError && <p className="staff-schedule-form-error" role="alert">{scheduleError}</p>}
                  {canEditSelected || canUpdateSelectedStatus ? (
                    <button type="submit" className="staff-schedule-submit-button">{canEditSelected ? 'Save changes' : 'Update status'}</button>
                  ) : (
                    <button type="button" className="staff-schedule-submit-button" disabled title="You can only edit schedules you created or are assigned to">Read-only</button>
                  )}
                  {!canEditSelected && !canUpdateSelectedStatus && <p className="staff-schedule-permission-note">You can view this schedule but cannot edit it or update its status.</p>}
                  {canCancelSelected && (
                    <button type="button" className="staff-schedule-cancel-button" onClick={() => requestCancelSchedule(selectedSchedule)}>Cancel schedule</button>
                  )}
                  {canCancelSelected && (
                    <button type="button" className="staff-schedule-cancel-button" onClick={() => requestArchiveSchedule(selectedSchedule)}>Archive schedule</button>
                  )}
                  {role === 'staff' && !canCancelSelected && (
                    <p className="staff-schedule-permission-note" title="Only the schedule creator may archive this event">
                      Only the schedule creator may archive this event.
                    </p>
                  )}

                  <button type="button" className="staff-schedule-view-asset" onClick={() => viewScheduleAsset(selectedSchedule)}>
                    View Equipment <span aria-hidden="true">→</span>
                  </button>
                </form>
                  </>
                )}
              </aside>
            </div>,
            document.body,
          )}
        </div>
      )}

      {mode === 'form' && draft && createPortal(
        <div className="staff-schedule-form-scrim" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setConfirmDiscard(true)
        }}>
          <section className="staff-schedule-form-page" role="dialog" aria-modal="true" aria-labelledby="staff-schedule-form-title">
          <button type="button" className="staff-schedule-back" onClick={() => setConfirmDiscard(true)}>‹ <span>Calendar</span></button>
          <div className="staff-schedule-form-heading"><span>DRAFT</span><h1 id="staff-schedule-form-title">{draft.maintenanceRequestId ? 'Schedule Reported Equipment' : 'Create Schedule'}</h1><p>{draft.maintenanceRequestId ? 'Set the date and details for this reported item.' : 'Plan an equipment session, inspection, or maintenance appointment.'}</p></div>
          <form className="staff-schedule-form" onSubmit={saveSchedule}>
            <label>Title *<input value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} placeholder="e.g. Projector inspection" required /></label>
            <label>Schedule type
              <select value={draft.type} onChange={(event) => {
                updateDraft('type', event.target.value)
                if (!event.target.value.toLowerCase().includes('inspect')) updateDraft('frequency', 'manual')
              }}>
                {draft.maintenanceRequestId ? (
                  <>
                    <option value="Inspection">Inspection</option>
                    <option value="Maintenance">Repair</option>
                  </>
                ) : (
                  <>
                    <option>Inspection appointment</option>
                    {(role === 'admin' || role === 'superadmin') && <option>Equipment session</option>}
                    {(role === 'admin' || role === 'superadmin') && <option>Maintenance</option>}
                    <option>Inspection</option>
                    {(role === 'admin' || role === 'superadmin') && <option>Appointment</option>}
                  </>
                )}
              </select>
            </label>
            {isInspectionSchedule(draft) && !draft.maintenanceRequestId && (
              <label>Schedule frequency
                <select
                  value={draft.frequency}
                  onChange={(event) => updateDraft('frequency', event.target.value)}
                >
                  <option value="manual">One-time / Manual</option>
                  <option value="quarterly" disabled={!canManageQuarterlySeries(role)} title="Only administrators can create quarterly series">
                    Every 3 months (Quarterly){!canManageQuarterlySeries(role) ? ' — Admin only' : ''}
                  </option>
                </select>
              </label>
            )}
            <label>Equipment *
              <select value={draft.equipment} onChange={(event) => updateDraftEquipment(event.target.value)} disabled={Boolean(draft.maintenanceRequestId)} required>
                <option value="">{assets.length ? 'Select equipment' : 'No equipment found'}</option>
                {equipmentOptions.map((equipment) => <option key={equipment} value={equipment}>{equipment}</option>)}
              </select>
            </label>
            <label>Department *
              <select value={draft.department} onChange={(event) => updateDraft('department', event.target.value)} disabled={Boolean(draft.maintenanceRequestId) || role !== 'superadmin'} required>
                <option value="">Select department</option>
                {activeDepartments.map(({ code, name }) => <option key={code} value={code}>{code} — {name}</option>)}
              </select>
            </label>
            <label>Date *<input
              type="date"
              min={todayIsoString}
              value={draft.date}
              onChange={(event) => updateDraftDate(event.target.value)}
              onBlur={(event) => {
                const dateValue = event.currentTarget.value
                if (!pastDateWarning && isPastDate(dateValue)) setPastDateWarning(dateValue)
              }}
              onInvalid={(event) => {
                if (isPastDate(event.currentTarget.value)) {
                  event.preventDefault()
                  setPastDateWarning(event.currentTarget.value)
                }
              }}
              required
            /></label>
            <div className="staff-schedule-time-fields">
              <label>Start time *<input type="time" value={draft.start} onChange={(event) => updateDraft('start', event.target.value)} required /></label>
              <label>End time *<input type="time" value={draft.end} onChange={(event) => updateDraft('end', event.target.value)} required /></label>
            </div>
            <label>Location *
              <select value={draft.location} onChange={(event) => updateDraft('location', event.target.value)} required>
                <option value="">Select location</option>
                {withCurrent(locationOptions, draft.location).map((lab) => <option key={lab} value={lab}>{lab}</option>)}
              </select>
            </label>
            <label>Participant / coordinator *
              <select value={draft.coordinatorUserId} onChange={(event) => updateDraft('coordinatorUserId', event.target.value)} disabled={role === 'staff'} required>
                <option value="">{coordinatorOptions.length ? 'Select a technician' : 'No technicians in this department — add one in User Management'}</option>
                {coordinatorOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="staff-schedule-description">Description (optional)<textarea value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} placeholder="Add a note about this schedule" rows="3" /></label>
            {(formError || lookupError) && <p className="staff-schedule-form-error" role="alert">{formError || lookupError}</p>}
            <div className="staff-schedule-form-actions">
              <button type="button" className="staff-schedule-cancel-button" onClick={() => setConfirmDiscard(true)}>Cancel</button>
              <button type="submit" className="staff-schedule-submit-button">{draft.maintenanceRequestId ? 'Save schedule' : 'Create Schedule'}</button>
            </div>
          </form>
          </section>
        </div>,
        document.body,
      )}

      {confirmDiscard && createPortal(
        <div className="staff-schedule-modal-scrim" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setConfirmDiscard(false)}>
          <section className="staff-schedule-modal" role="dialog" aria-modal="true" aria-labelledby="discard-title">
            <span className="staff-schedule-modal-icon">!</span>
            <h2 id="discard-title">Discard this schedule draft?</h2>
            <p>Your unsaved changes will be lost. No schedule will be created.</p>
            <button type="button" className="staff-schedule-modal-primary" onClick={discardDraft}>Discard</button>
            <button type="button" className="staff-schedule-modal-secondary" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
          </section>
        </div>,
        document.body,
      )}

      {pastDateWarning && createPortal(
        <div className="staff-schedule-modal-scrim staff-schedule-past-date-scrim" role="presentation">
          <section className="staff-schedule-modal staff-schedule-past-date-warning" role="alertdialog" aria-modal="true" aria-labelledby="past-date-title">
            <span className="staff-schedule-modal-icon">!</span>
            <h2 id="past-date-title">Past dates can't be scheduled</h2>
            <p>
              Schedules can only be set for <strong>today or future dates</strong>. The selected date,{' '}
              <strong>{formatDate(pastDateWarning, { month: '2-digit', day: '2-digit', year: 'numeric' })}</strong>,
              is before today, <strong>{formatDate(dateKey(new Date()), { month: '2-digit', day: '2-digit', year: 'numeric' })}</strong>.
              Past dates cannot be scheduled.
            </p>
            <button type="button" className="staff-schedule-modal-primary" onClick={setDraftDateToToday}>Set to Today</button>
            <button type="button" className="staff-schedule-modal-secondary" onClick={() => setPastDateWarning(null)}>
              Close
            </button>
          </section>
        </div>,
        document.body,
      )}

      {cancelTarget && (
        <div className="staff-schedule-modal-scrim" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setCancelTarget(null)}>
          <section className="staff-schedule-modal staff-schedule-past-date-warning" role="alertdialog" aria-modal="true" aria-labelledby="cancel-schedule-title">
            <span className="staff-schedule-modal-icon">!</span>
            <h2 id="cancel-schedule-title">Cancel this inspection?</h2>
            {cancelTarget.seriesId && (
              <label className="staff-schedule-cancel-scope">Cancel
                <select value={cancelScope} onChange={(event) => setCancelScope(event.target.value)}>
                  <option value="occurrence">This occurrence only</option>
                  {canManageQuarterlySeries(role) && <option value="future">This and future occurrences in the series</option>}
                </select>
              </label>
            )}
            <p>This will mark {cancelTarget.title} as canceled and notify the coordinator and administrators.</p>
            <button type="button" className="staff-schedule-modal-primary" onClick={confirmCancelSchedule}>Confirm cancellation</button>
            <button type="button" className="staff-schedule-modal-secondary" onClick={() => setCancelTarget(null)}>Keep schedule</button>
          </section>
        </div>
      )}

      {archiveTarget && (
        <div className="staff-schedule-modal-scrim" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setArchiveTarget(null)}>
          <section className="staff-schedule-modal staff-schedule-past-date-warning" role="alertdialog" aria-modal="true" aria-labelledby="archive-schedule-title">
            <span className="staff-schedule-modal-icon">!</span>
            <h2 id="archive-schedule-title">Archive this schedule?</h2>
            {archiveTarget.seriesId && canManageQuarterlySeries(role) && (
              <label className="staff-schedule-cancel-scope">Archive
                <select value={archiveScope} onChange={(event) => setArchiveScope(event.target.value)}>
                  <option value="occurrence">This occurrence only</option>
                  <option value="series">The entire quarterly series</option>
                </select>
              </label>
            )}
            {scheduleError && <p className="staff-schedule-form-error" role="alert">{scheduleError}</p>}
            <p>{archiveTarget.title} will be hidden from the calendar. Nothing is deleted; the record is kept for history.</p>
            <button type="button" className="staff-schedule-modal-primary" onClick={confirmArchiveSchedule}>Archive schedule</button>
            <button type="button" className="staff-schedule-modal-secondary" onClick={() => { setArchiveTarget(null); setScheduleError('') }}>Keep schedule</button>
          </section>
        </div>
      )}

      {quarterlyRuleOpen && (
        <div className="staff-schedule-modal-scrim" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setQuarterlyRuleOpen(false)}>
          <section className="staff-schedule-modal" role="dialog" aria-modal="true" aria-labelledby="quarterly-rules-title">
            <h2 id="quarterly-rules-title">Quarterly schedule rules</h2>
            <p>Quarterly inspections recur every 3 months. Choose how many occurrences a new series includes.</p>
            <form onSubmit={saveQuarterlyRule}>
              <label className="staff-schedule-cancel-scope">Occurrences
                <select value={quarterlyRuleDraft} onChange={(event) => setQuarterlyRuleDraft(Number(event.target.value))}>
                  {Array.from({ length: 11 }, (_, index) => index + 2).map((count) => (
                    <option key={count} value={count}>{count} occurrences</option>
                  ))}
                </select>
              </label>
              {quarterlyRuleError && <p className="staff-schedule-form-error" role="alert">{quarterlyRuleError}</p>}
              <button type="submit" className="staff-schedule-modal-primary">Save rule</button>
              <button type="button" className="staff-schedule-modal-secondary" onClick={() => setQuarterlyRuleOpen(false)}>Cancel</button>
            </form>
          </section>
        </div>
      )}

      {savedSchedule && (
        <div className="staff-schedule-modal-scrim" role="presentation">
          <section className="staff-schedule-modal staff-schedule-success" role="dialog" aria-modal="true" aria-labelledby="schedule-saved-title">
            <span className="staff-schedule-success-icon">✓</span>
            <h2 id="schedule-saved-title">{savedSchedule.seriesId ? 'Quarterly inspection series created' : savedSchedule.type.toLowerCase().includes('maint') ? 'Scheduled Repair' : 'Schedule Created'}</h2>
            <p>{savedSchedule.title} has been added to your calendar{savedSchedule.seriesId ? ` for ${savedSchedule.occurrenceCount} quarterly occurrences` : ''}.</p>
            <button type="button" className="staff-schedule-modal-primary" onClick={() => setSavedSchedule(null)}>Back to Calendar</button>
          </section>
        </div>
      )}
      {scheduleToast && (
        <div className="staff-schedule-toast" role="status" aria-live="polite">{scheduleToast}</div>
      )}
    </Layout>
  )
}

function ScheduleCard({ schedule, departmentLabel, onClick }) {
  return (
    <button type="button" className={`staff-schedule-event-card ${eventClass(schedule)}`} onClick={onClick}>
      <span className="staff-schedule-event-time">{schedule.isReport ? `Reported ${formatTime(schedule.start)}` : `${formatTime(schedule.start)}–${formatTime(schedule.end)}`}</span>
      <span className="staff-schedule-event-content">
        <strong>{schedule.title}</strong>
        <small>{schedule.equipment}{schedule.location ? ` · ${schedule.location}` : ''}</small>
        <small>Department: {departmentLabel}</small>
        {schedule.isReport && <small>Reported by: {schedule.reportedBy}</small>}
        <span className="staff-schedule-event-tags"><span>{schedule.type}</span><span>{schedule.status}</span></span>
      </span>
      <span className="staff-schedule-event-arrow" aria-hidden="true">›</span>
    </button>
  )
}

function EmptyScheduleMessage({ message }) {
  return (
    <div className="staff-schedule-empty">
      <span className="staff-schedule-empty-icon"><StaffIcon name="calendar" /></span>
      <strong>{message}</strong>
      <span>Use New schedule to add an event.</span>
    </div>
  )
}

export default Calendar
