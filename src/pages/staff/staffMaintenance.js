import { initialEquipment, initialTickets } from '../admin/adminData.jsx'
import {
  getAssetStatusForReportStatus,
  getReportStatusForAssetStatus,
  normalizeStatus,
  STATUS_CONFIG,
} from './staffStatusConfig.js'

const staffTicketsStorageKey = 'cems-staff-maintenance-tickets'
const staffEquipmentStorageKey = 'cems-staff-equipment-updates'

function notifyStaffDataChange() {
  window.dispatchEvent(new Event('cems-staff-data-change'))
}

function getEquipmentOverrides() {
  const saved = localStorage.getItem(staffEquipmentStorageKey)
  return saved ? JSON.parse(saved) : {}
}

function getEquipmentRecords(tickets) {
  const knownAssetIds = new Set(initialEquipment.map((asset) => asset.id))
  const reportedAssets = new Map()

  tickets.forEach((ticket) => {
    const assetId = typeof ticket.assetId === 'string' ? ticket.assetId.trim() : ''
    if (!assetId || assetId === 'Not supplied' || knownAssetIds.has(assetId) || reportedAssets.has(assetId)) return

    reportedAssets.set(assetId, {
      id: assetId,
      name: ticket.asset || assetId,
      category: 'Not categorized',
      location: 'Not recorded',
      condition: 'Needs Repair',
      status: getAssetStatusForReportStatus(ticket.status) || 'Out of Service',
      date: ticket.date || 'Not recorded',
      cost: 0,
      warranty: 'Not recorded',
      model: '',
      serial: '',
    })
  })

  return [...initialEquipment, ...reportedAssets.values()]
}

function restoreStorageValue(key, value) {
  if (value === null) {
    localStorage.removeItem(key)
  } else {
    localStorage.setItem(key, value)
  }
}

function persistStaffChanges({ tickets, equipmentOverrides }) {
  const previousTickets = localStorage.getItem(staffTicketsStorageKey)
  const previousOverrides = localStorage.getItem(staffEquipmentStorageKey)

  try {
    if (equipmentOverrides !== undefined) {
      localStorage.setItem(staffEquipmentStorageKey, JSON.stringify(equipmentOverrides))
    }
    if (tickets !== undefined) {
      localStorage.setItem(staffTicketsStorageKey, JSON.stringify(tickets))
    }
  } catch (saveError) {
    try {
      restoreStorageValue(staffTicketsStorageKey, previousTickets)
      restoreStorageValue(staffEquipmentStorageKey, previousOverrides)
    } catch (rollbackError) {
      const saveMessage = saveError instanceof Error ? saveError.message : String(saveError)
      const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError)
      throw new Error(
        `Staff data could not be saved (${saveMessage}) or rolled back: ${rollbackMessage}`,
        { cause: rollbackError }
      )
    }
    throw saveError
  }

  notifyStaffDataChange()
}

function getNextUpdateTimestamp(tickets, assetId) {
  const latestTimestamp = tickets.reduce((latest, ticket) => {
    if (ticket.assetId !== assetId) return latest
    const updatedAt = Date.parse(ticket.updatedAt || '')
    return Number.isFinite(updatedAt) ? Math.max(latest, updatedAt) : latest
  }, 0)
  return new Date(Math.max(Date.now(), latestTimestamp + 1)).toISOString()
}

export function getStaffTickets() {
  const saved = localStorage.getItem(staffTicketsStorageKey)
  return saved ? JSON.parse(saved) : initialTickets
}

export function saveStaffTickets(tickets) {
  localStorage.setItem(staffTicketsStorageKey, JSON.stringify(tickets))
  notifyStaffDataChange()
}

export function createStaffTicket({ asset, assetId, issue, severity, description, attachmentName }) {
  const tickets = getStaffTickets()
  const nextNumber = tickets.reduce((highest, ticket) => {
    const number = Number(ticket.id.match(/^TASK-(\d+)$/)?.[1] || 0)
    return Math.max(highest, number)
  }, 0) + 1
  const ticket = {
    id: `TASK-${String(nextNumber).padStart(3, '0')}`,
    assetId: assetId.trim() || 'Not supplied',
    asset: asset.trim(),
    issue,
    severity,
    status: 'Unassigned',
    reporter: 'Staff',
    technician: 'Unassigned',
    description: attachmentName ? `${description}\nAttachment selected: ${attachmentName}` : description,
    date: new Date().toLocaleDateString(),
    createdAt: new Date().toISOString(),
  }
  saveStaffTickets([ticket, ...tickets])
  return ticket
}

export function updateStaffTicket(ticketId, updates) {
  const tickets = getStaffTickets()
  const currentTask = tickets.find((ticket) => ticket.id === ticketId)
  if (!currentTask) throw new Error(`Maintenance task ${ticketId} could not be found.`)
  const status = normalizeStatus(updates.status ?? currentTask.status)
  if (!status || !STATUS_CONFIG[status].taskStatus) {
    throw new Error('Choose a valid maintenance task status.')
  }
  const updatedAt = getNextUpdateTimestamp(tickets, currentTask.assetId)

  const updatedTickets = tickets.map((ticket) => (
    ticket.id === ticketId ? { ...ticket, ...updates, status, updatedAt } : ticket
  ))
  const asset = getStaffEquipment().find((item) => item.id === currentTask.assetId)
  const linkedAssetStatus = getAssetStatusForReportStatus(status)
  if (asset && linkedAssetStatus) {
    const equipmentOverrides = getEquipmentOverrides()
    equipmentOverrides[asset.id] = {
      ...equipmentOverrides[asset.id],
      status: linkedAssetStatus,
      condition: status === 'Unserviceable'
        ? 'Unserviceable'
        : status === 'Completed'
          ? 'Good / Working'
          : asset.condition,
      updatedAt,
    }
    persistStaffChanges({ tickets: updatedTickets, equipmentOverrides })
  } else {
    saveStaffTickets(updatedTickets)
  }
  return updatedTickets.find((ticket) => ticket.id === ticketId)
}

export function getStaffEquipment() {
  const tickets = getStaffTickets()
  const equipmentRecords = getEquipmentRecords(tickets)
  const equipmentOverrides = getEquipmentOverrides()
  const latestTaskByAsset = new Map()
  tickets.forEach((ticket) => {
    const currentTask = latestTaskByAsset.get(ticket.assetId)
    const currentTime = Date.parse(currentTask?.updatedAt || currentTask?.repairDate || currentTask?.date || '') || 0
    const candidateTime = Date.parse(ticket.updatedAt || ticket.repairDate || ticket.date || '') || 0
    if (!currentTask || candidateTime >= currentTime) latestTaskByAsset.set(ticket.assetId, ticket)
  })

  return equipmentRecords.map((asset) => {
    const latestTask = latestTaskByAsset.get(asset.id)
    const manualUpdate = equipmentOverrides[asset.id]
    const taskUpdatedAt = Date.parse(latestTask?.updatedAt || latestTask?.repairDate || latestTask?.date || '') || 0
    const manualUpdatedAt = Date.parse(manualUpdate?.updatedAt || '') || 0
    const taskStatus = normalizeStatus(latestTask?.status)
    const linkedAssetStatus = getAssetStatusForReportStatus(taskStatus)
    const taskCondition = taskStatus === 'Unserviceable'
      ? 'Unserviceable'
      : taskStatus === 'Completed'
        ? 'Good / Working'
        : asset.condition

    if (manualUpdate && (!latestTask || manualUpdatedAt >= taskUpdatedAt)) {
      return {
        ...asset,
        ...manualUpdate,
        reportStatus: taskStatus,
      }
    }
    return {
      ...asset,
      ...(latestTask && linkedAssetStatus ? { status: linkedAssetStatus, condition: taskCondition } : {}),
      reportStatus: taskStatus,
    }
  })
}

export function updateStaffEquipment(assetId, updates) {
  const asset = getStaffEquipment().find((item) => item.id === assetId)
  if (!asset) {
    throw new Error(`Equipment ${assetId} could not be found.`)
  }
  const status = normalizeStatus(updates.status)
  if (!status || !STATUS_CONFIG[status].assetAvailability) {
    throw new Error('Choose a valid equipment status.')
  }
  if (typeof updates.condition !== 'string' || !updates.condition.trim()) {
    throw new Error('Enter an equipment condition.')
  }

  const equipmentOverrides = getEquipmentOverrides()
  const updatedAt = new Date().toISOString()
  equipmentOverrides[assetId] = {
    ...equipmentOverrides[assetId],
    status,
    condition: updates.condition.trim(),
    updatedAt,
  }

  const linkedReportStatus = getReportStatusForAssetStatus(status)
  const tickets = getStaffTickets()
  const linkedTickets = tickets.filter((ticket) => ticket.assetId === assetId)
  const updatedTickets = linkedTickets.length
    ? tickets.map((ticket) => ticket.assetId === assetId
      ? { ...ticket, status: linkedReportStatus, updatedAt }
      : ticket)
    : undefined

  persistStaffChanges({ tickets: updatedTickets, equipmentOverrides })
  return getStaffEquipment().find((item) => item.id === assetId)
}
