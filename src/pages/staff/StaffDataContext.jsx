import { useCallback, useEffect, useMemo, useState } from 'react'
import { getStaffEquipment, getStaffTickets, updateStaffEquipment, updateStaffTicket } from './staffMaintenance.js'
import { normalizeStatus, STATUS_CONFIG, getStatusStyle } from './staffStatusConfig.js'
import StaffDataContext from './staffDataContext.js'

function loadStaffData() {
  return {
    assets: getStaffEquipment(),
    tasks: getStaffTickets(),
  }
}

export function StaffDataProvider({ children }) {
  const [staffData, setStaffData] = useState(loadStaffData)
  const [confirmation, setConfirmation] = useState(null)

  const refresh = useCallback(() => setStaffData(loadStaffData()), [])

  useEffect(() => {
    const onDataChange = () => refresh()
    const onStorage = (event) => {
      if (!event.key || event.key.startsWith('cems-staff-')) refresh()
    }

    window.addEventListener('cems-staff-data-change', onDataChange)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('cems-staff-data-change', onDataChange)
      window.removeEventListener('storage', onStorage)
    }
  }, [refresh])

  useEffect(() => {
    if (!confirmation) return undefined
    const timeout = window.setTimeout(() => setConfirmation(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [confirmation])

  const updateAsset = useCallback((assetId, updates) => {
    const status = normalizeStatus(updates.status)
    if (!status || !STATUS_CONFIG[status].assetAvailability) {
      throw new Error('Choose a valid equipment status.')
    }
    const asset = updateStaffEquipment(assetId, { ...updates, status })
    refresh()
    setConfirmation({ id: asset.id, name: asset.name, status: asset.reportStatus || asset.status })
    return asset
  }, [refresh])

  const updateTask = useCallback((taskId, updates) => {
    const task = updateStaffTicket(taskId, updates)
    const asset = loadStaffData().assets.find((item) => item.id === task.assetId)
    refresh()
    setConfirmation({
      id: asset?.id || task.assetId,
      name: asset?.name || task.asset,
      status: task.status,
    })
    return task
  }, [refresh])

  const value = useMemo(() => ({
    assets: staffData.assets,
    tasks: staffData.tasks,
    updateAsset,
    updateTask,
    refresh,
  }), [staffData, updateAsset, updateTask, refresh])

  return (
    <StaffDataContext.Provider value={value}>
      {children}
      {confirmation && (
        <div className="staff-status-toast" role="status" aria-live="polite">
          <span>
            <strong>{confirmation.id} · {confirmation.name}</strong>
            <small>Updated to <b>{confirmation.status}</b></small>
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
