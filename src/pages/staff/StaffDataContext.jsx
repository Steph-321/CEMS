import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { getCurrentUser } from '../auth/localAuth.js'
import { STATUS_CONFIG, getStatusStyle } from './staffStatusConfig.js'
import StaffDataContext from './staffDataContext.js'

const openStatuses = ['Unassigned', 'Assigned', 'In Progress', 'For Review']

// API rows → the shapes the Staff screens already use (asset.id is the asset code, task.id the request code).
function toAsset(row, latestTaskStatus) {
  return {
    id: row.assetCode,
    equipmentId: row.equipmentId,
    name: row.equipmentName,
    category: row.categoryName || 'Not categorized',
    location: row.location || 'Location not recorded',
    department: row.departmentCode,
    condition: row.condition || '',
    status: row.availabilityStatus,
    date: row.assetDate,
    cost: row.acquisitionCost,
    warranty: row.warrantyExpiry || 'None',
    model: [row.brand, row.model].filter(Boolean).join(' '),
    serial: row.serialNumber || '',
    reportStatus: latestTaskStatus || null,
  }
}

function toTask(row, myId) {
  return {
    id: row.requestCode,
    requestId: row.requestId,
    assetId: row.assetCode,
    asset: row.equipmentName,
    location: row.location,
    issue: row.issueCategory,
    severity: row.severity,
    status: row.requestStatus,
    reporter: row.reportedBy || 'Staff',
    technician: row.assignedTo || 'Unassigned',
    description: row.description,
    date: new Date(row.submittedAt).toLocaleString(),
    createdAt: row.submittedAt,
    updatedAt: row.closedAt || row.submittedAt,
    repairCost: row.repairCost ?? '',
    // Work this staff member can act on: a repair assigned to them that is not finished yet.
    actionable: String(row.assignedStaffUserId) === String(myId) && ['Assigned', 'In Progress'].includes(row.requestStatus),
  }
}

export function StaffDataProvider({ children }) {
  const [data, setData] = useState({ assets: [], tasks: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [online, setOnline] = useState(() => navigator.onLine)
  const [confirmation, setConfirmation] = useState(null)

  const refresh = useCallback(async () => {
    if (getCurrentUser()?.role !== 'Staff') return
    try {
      const [equipment, requests] = await Promise.all([apiFetch('/equipment'), apiFetch('/maintenance')])
      const myId = getCurrentUser()?.id
      const tasks = (requests || []).map((row) => toTask(row, myId))
      const latestOpen = new Map()
      tasks.forEach((task) => { if (openStatuses.includes(task.status) && !latestOpen.has(task.assetId)) latestOpen.set(task.assetId, task.status) })
      setData({ assets: (equipment || []).filter((row) => !row.isArchived).map((row) => toAsset(row, latestOpen.get(row.assetCode))), tasks })
      setError('')
    } catch (loadError) {
      setError(loadError.message || 'Could not load equipment from the server.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const first = window.setTimeout(refresh, 0)
    const goOnline = () => { setOnline(true); refresh() }
    const goOffline = () => setOnline(false)
    const onFocus = () => refresh()
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    window.addEventListener('focus', onFocus)
    window.addEventListener('cems-staff-data-change', onFocus)
    return () => {
      window.clearTimeout(first)
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('cems-staff-data-change', onFocus)
    }
  }, [refresh])

  useEffect(() => {
    if (!confirmation) return undefined
    const timeout = window.setTimeout(() => setConfirmation(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [confirmation])

  const requireOnline = () => {
    if (!navigator.onLine) throw new Error('You are offline. Your entries are kept; send them again when you have signal.')
  }

  /** Reports a problem on a registered asset, or registers the supplied manual asset with the report. */
  const createTask = useCallback(async ({ assetId, manualAsset, issue, severity, description, photoFileName }) => {
    requireOnline()
    const code = String(assetId || '').trim().toLowerCase()
    const asset = data.assets.find((item) => item.id.toLowerCase() === code || item.serial.toLowerCase() === code)
    if (!asset && (!manualAsset?.name?.trim() || !manualAsset?.assetTag?.trim())) {
      throw new Error('Enter the unregistered equipment name and asset/tag ID.')
    }
    const row = await apiFetch('/maintenance', {
      method: 'POST',
      body: {
        equipmentId: asset?.equipmentId || null,
        manualAsset: asset ? null : manualAsset,
        issueCategory: issue,
        severity,
        description,
        photoFileName: photoFileName || null,
      },
    })
    await refresh()
    setConfirmation({ id: row.assetCode, name: row.equipmentName, status: 'Unassigned', text: 'Problem reported to your administrator' })
    return toTask(row, getCurrentUser()?.id)
  }, [data.assets, refresh])

  /** Records the repair result (POST /api/maintenance/{id}/repair-report). An administrator then reviews and closes it. */
  const updateTask = useCallback(async (taskId, updates) => {
    requireOnline()
    const task = data.tasks.find((item) => item.id === taskId)
    if (!task) throw new Error(`Maintenance task ${taskId} could not be found.`)
    const unserviceable = updates.status === 'Unserviceable'
    const steps = String(updates.repairSteps || '').trim()
    const cost = String(updates.repairCost ?? '').trim()
    await apiFetch(`/maintenance/${task.requestId}/repair-report`, {
      method: 'POST',
      body: {
        actionPerformed: (String(updates.actionPerformed || '').trim() || steps.split('\n')[0] || (unserviceable ? 'Assessed as unserviceable' : 'Repair completed')).slice(0, 150),
        repairSteps: steps || null,
        partsReplaced: String(updates.partsReplaced || '').trim() || null,
        repairCost: cost === '' ? null : Number(cost),
        proposedOutcome: unserviceable ? 'Unserviceable' : 'Repaired',
        unserviceableReason: unserviceable ? String(updates.unserviceableReason || '').trim() : null,
        evidenceFileName: updates.evidenceFileName || null,
      },
    })
    await refresh()
    setConfirmation({ id: task.assetId, name: task.asset, status: 'For Review', text: 'Repair report sent for review' })
    return { ...task, status: 'For Review' }
  }, [data.tasks, refresh])

  /** Tells the administrator work has begun (POST /api/maintenance/{id}/start): Assigned → In Progress. */
  const startTask = useCallback(async (taskId) => {
    requireOnline()
    const task = data.tasks.find((item) => item.id === taskId)
    if (!task) throw new Error(`Maintenance task ${taskId} could not be found.`)
    await apiFetch(`/maintenance/${task.requestId}/start`, { method: 'POST' })
    await refresh()
    setConfirmation({ id: task.assetId, name: task.asset, status: 'In Progress', text: 'Repair started' })
  }, [data.tasks, refresh])

  const value = useMemo(() => ({
    assets: data.assets,
    tasks: data.tasks,
    loading,
    error,
    online,
    createTask,
    updateTask,
    startTask,
    refresh,
  }), [data, loading, error, online, createTask, updateTask, startTask, refresh])

  return (
    <StaffDataContext.Provider value={value}>
      {children}
      {confirmation && (
        <div className="staff-status-toast" role="status" aria-live="polite">
          <span>
            <strong>{confirmation.id} · {confirmation.name}</strong>
            <small>{confirmation.text}</small>
          </span>
          <span className="staff-status-toast-pill" style={getStatusStyle(confirmation.status)}>
            <i aria-hidden="true" />
            {STATUS_CONFIG[confirmation.status]?.label || confirmation.status}
          </span>
        </div>
      )}
    </StaffDataContext.Provider>
  )
}
