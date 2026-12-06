import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { STATUS_CONFIG } from './staffStatusConfig.js'
import StaffLayout, { StaffIcon } from './StaffLayout.jsx'
import EquipmentUpdateButton from './EquipmentUpdateButton.jsx'
import { PhotoInput } from '../shared/Photo.jsx'
import { useStaffData } from './useStaffData.js'

function StaffRepair({ setPath, ticketId, showResult = false }) {
  const { assets: equipmentList, tasks, updateTask, startTask } = useStaffData()
  const task = tasks.find((ticket) => ticket.id === ticketId)
  const equipment = equipmentList.find((asset) => asset.id === task?.assetId)
  const [action, setAction] = useState('')
  const [evidenceFileName, setEvidenceFileName] = useState('')
  const [starting, setStarting] = useState(false)
  const [steps, setSteps] = useState(task?.repairSteps || '')
  // The API gives the cost as a number; the input and .trim() need text.
  const [cost, setCost] = useState(String(task?.repairCost ?? ''))
  const [parts, setParts] = useState(task?.partsReplaced || '')
  const [reason, setReason] = useState(task?.unserviceableReason || '')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [report, setReport] = useState(null)
  const finished = ['For Review', 'Completed', 'Unserviceable'].includes(task?.status)

  // The latest repair report for a finished request (steps, parts, cost), straight from the API.
  useEffect(() => {
    if (!finished || !task?.requestId) return undefined
    let cancelled = false
    apiFetch(`/maintenance/${task.requestId}`)
      .then((detail) => {
        if (cancelled) return
        const reports = detail?.repairReports || []
        setReport(reports.reduce((latest, item) => (!latest || item.maintenanceLogId > latest.maintenanceLogId ? item : latest), null))
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [finished, task?.requestId])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const saveOutcome = async (status) => {
    setError('')
    setSaving(true)
    try {
      await updateTask(ticketId, {
        status,
        actionPerformed: action.trim(),
        evidenceFileName,
        repairSteps: steps.trim(),
        repairCost: cost.trim(),
        partsReplaced: parts.trim(),
        unserviceableReason: reason.trim(),
        repairDate: new Date().toLocaleDateString(),
      })
      setConfirmation('')
      navigate(`/staff/repair/${ticketId}/result`)
    } catch (saveError) {
      setError(`${saveError instanceof Error ? saveError.message : 'Repair details could not be sent.'} Your entries are kept.`)
    } finally {
      setSaving(false)
    }
  }

  const start = async () => {
    setError('')
    setStarting(true)
    try {
      await startTask(ticketId)
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'The repair could not be started.')
    } finally {
      setStarting(false)
    }
  }

  const viewAsset = () => {
    if (equipment) {
      navigate(`/staff/inventory/${task.assetId}`)
    } else {
      navigate('/staff/inventory')
    }
  }

  if (!task) {
    return (
      <StaffLayout setPath={setPath} activePath="notifications">
        <section className="staff-repair-not-found">
          <h1>Task not found</h1>
          <p>This maintenance task is not available.</p>
          <button type="button" onClick={() => navigate('/staff/notifications')}>Back to tasks</button>
        </section>
      </StaffLayout>
    )
  }

  if (showResult && !finished) {
    return (
      <StaffLayout setPath={setPath} activePath="notifications">
        <section className="staff-repair-not-found">
          <h1>No repair outcome yet</h1>
          <p>Save a verified repair outcome before viewing the result.</p>
          <button type="button" onClick={() => navigate(`/staff/repair/${task.id}`)}>Enter repair details</button>
        </section>
      </StaffLayout>
    )
  }

  if (showResult || finished) {
    const pending = task.status === 'For Review'
    const unserviceable = task.status === 'Unserviceable' || report?.maintenanceStatus === 'Unserviceable'
    return (
      <StaffLayout setPath={setPath} activePath="notifications">
        <div className="staff-repair-page">
          <button type="button" className="staff-report-back staff-repair-back" onClick={() => navigate(`/staff/notifications/${task.id}`)}>
            <span aria-hidden="true">←</span> Request details
          </button>
          <section className={`staff-repair-result ${unserviceable ? 'unserviceable' : 'completed'}`}>
            <span className="staff-repair-result-icon">{unserviceable ? '!' : '✓'}</span>
            <h1>{pending ? 'Repair report sent for review' : unserviceable ? 'Item marked unserviceable' : 'Repair completed'}</h1>
            <p>{task.asset} · {task.assetId}</p>
            <span className={`staff-report-status-badge ${unserviceable ? 'unserviceable' : 'completed'}`}>
              {pending ? `Awaiting review · proposed ${unserviceable ? 'unserviceable' : 'repaired'}` : unserviceable ? 'Unserviceable' : 'Repaired · Completed'}
            </span>
          </section>

          <section className="staff-repair-result-card">
            <h2>{unserviceable ? 'Assessment details' : 'Repair details'}</h2>
            {unserviceable && <div><span>Reason</span><strong>{report?.unserviceableReason || 'No reason recorded.'}</strong></div>}
            {!unserviceable && <div><span>Steps taken</span><strong>{report?.repairSteps || report?.actionPerformed || 'Not recorded.'}</strong></div>}
            {!unserviceable && <div><span>Parts replaced</span><strong>{report?.partsReplaced || 'None recorded.'}</strong></div>}
            <div><span>Repair cost</span><strong>{report?.repairCost != null ? `₱${Number(report.repairCost).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : 'Not recorded'}</strong></div>
            <div><span>Assigned technician</span><strong>{task.technician}</strong></div>
            <div><span>Recorded date</span><strong>{report?.completedAt ? new Date(report.completedAt).toLocaleString() : task.date}</strong></div>
            {equipment && <div><span>Item status</span><strong>{STATUS_CONFIG[equipment.status]?.label || equipment.status}</strong></div>}
          </section>
          {equipment && (
            <EquipmentUpdateButton
              asset={equipment}
              className="staff-repair-update-button"
              label="Item details"
            />
          )}

          <p className="staff-repair-readonly-note">
            {pending ? 'Your administrator reviews this report and closes the request.' : 'This record is read-only. Report a new problem if more work is needed.'}
          </p>
          <div className="staff-repair-result-actions">
            <button type="button" className="staff-repair-primary" onClick={viewAsset}>Item log</button>
            <button type="button" className="staff-repair-secondary" onClick={() => navigate('/staff/notifications')}>Back to tasks</button>
          </div>
        </div>
      </StaffLayout>
    )
  }

  if (!task.actionable) {
    return (
      <StaffLayout setPath={setPath} activePath="notifications">
        <section className="staff-repair-not-found">
          <h1>{task.technician === 'Unassigned' ? 'Not assigned yet' : 'Assigned to someone else'}</h1>
          <p>{task.technician === 'Unassigned' ? 'Your administrator assigns this repair before anyone records work on it.' : `Only ${task.technician} can record this repair.`}</p>
          <button type="button" onClick={() => navigate(`/staff/notifications/${task.id}`)}>Back to task</button>
        </section>
      </StaffLayout>
    )
  }

  return (
    <StaffLayout setPath={setPath} activePath="notifications">
      <div className="staff-repair-page">
        <button type="button" className="staff-report-back staff-repair-back" onClick={() => navigate(`/staff/notifications/${task.id}`)}>
          <span aria-hidden="true">←</span> Request details
        </button>
        <div className="staff-view-heading staff-repair-heading">
          <div><h1>Record repair</h1><p>{task.id} · Assigned to {task.technician}</p></div>
        </div>

        <section className="staff-repair-overview">
          <div className="staff-repair-section-heading"><span>Request details</span><span className="staff-report-status-badge assigned">{STATUS_CONFIG[task.status]?.label || task.status}</span></div>
          <div className="staff-repair-overview-grid">
            <div><span>Request</span><strong>{task.id}</strong></div>
            <div><span>Equipment ID</span><strong>{task.assetId}</strong></div>
            <div><span>Equipment</span><strong>{task.asset}</strong></div>
            <div><span>Issue / severity</span><strong>{task.issue} · {task.severity}</strong></div>
            <div><span>Assigned technician</span><strong>{task.technician}</strong></div>
            <div><span>Reported date</span><strong>{task.date}</strong></div>
            {equipment && <div><span>Item status</span><strong>{STATUS_CONFIG[equipment.status]?.label || equipment.status}</strong></div>}
          </div>
          {equipment && (
            <EquipmentUpdateButton
              asset={equipment}
              className="staff-repair-update-button"
              label="Item details"
            />
          )}
          {task.status === 'Assigned' && (
            <button type="button" className="staff-repair-primary" onClick={start} disabled={starting}>
              {starting ? 'Starting…' : 'Start repair'}
            </button>
          )}
          {task.status === 'Assigned' && <p className="staff-repair-readonly-note">Tap Start repair when you begin, so your administrator sees the work is in progress.</p>}
          {error && <p className="staff-scan-error" role="alert">{error}</p>}
          <div className="staff-repair-reported-issue"><span>Reported issue</span><p>{task.description || 'No description supplied.'}</p></div>
        </section>

        <form className="staff-repair-form" onSubmit={(event) => { event.preventDefault(); setConfirmation('Completed') }}>
          <label>Action performed (short summary)
            <input value={action} onChange={(event) => setAction(event.target.value)} maxLength={150} placeholder="e.g. Replaced power supply" />
          </label>
          <label>Steps taken to resolve issue *
            <textarea value={steps} onChange={(event) => setSteps(event.target.value)} placeholder="Describe the repair work performed" required />
          </label>
          <label>Repair cost (₱)
            <input type="number" min="0" step="0.01" value={cost} onChange={(event) => setCost(event.target.value)} placeholder="Enter amount or leave blank" />
          </label>
          <label>Parts replaced
            <textarea value={parts} onChange={(event) => setParts(event.target.value)} placeholder="List replaced parts, or leave blank if none" />
          </label>
          <PhotoInput label="Evidence photo (optional)" onChange={setEvidenceFileName} />
          {error && <p className="staff-scan-error" role="alert">{error}</p>}
          <button type="submit" className="staff-repair-primary" disabled={!steps.trim()}>
            <StaffIcon name="inventory" /> Mark as Repaired
          </button>
          <button type="button" className="staff-repair-secondary" onClick={() => { setConfirmation('Unserviceable'); setError('') }}>
            Mark as Unserviceable
          </button>
        </form>

        {confirmation && (
          <div className="staff-repair-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmation('') }}>
            <section className="staff-repair-modal" role="dialog" aria-modal="true" aria-labelledby="staff-repair-confirm-title">
              <button type="button" className="staff-repair-modal-close" data-dialog-close aria-label="Close confirmation" onClick={() => setConfirmation('')}>×</button>
              <span className={`staff-repair-modal-icon ${confirmation === 'Unserviceable' ? 'warning' : ''}`}>{confirmation === 'Unserviceable' ? '!' : '✓'}</span>
              <h2 id="staff-repair-confirm-title">{confirmation === 'Unserviceable' ? 'Mark as Unserviceable?' : 'Mark as Repaired?'}</h2>
              <p>{task.id} · {task.asset} · {task.assetId}</p>
              {confirmation === 'Completed' ? (
                <div className="staff-repair-confirm-summary">
                  <div><span>Steps taken</span><strong>{steps}</strong></div>
                  <div><span>Repair cost</span><strong>{cost ? `₱${cost}` : 'Not recorded'}</strong></div>
                  <div><span>Parts replaced</span><strong>{parts || 'None recorded'}</strong></div>
                  <small>Confirm only after verifying the repair and details above.</small>
                </div>
              ) : (
                <label className="staff-repair-reason">Assessment reason *
                  <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this equipment cannot be repaired" required />
                  <small>Your administrator reviews this before the item is marked out of service.</small>
                </label>
              )}
              {error && <p className="staff-scan-error" role="alert">{error}</p>}
              <button
                type="button"
                className="staff-repair-primary"
                disabled={saving || (confirmation === 'Unserviceable' ? !reason.trim() : !steps.trim())}
                onClick={() => saveOutcome(confirmation)}
              >
                {saving ? 'Sending…' : confirmation === 'Unserviceable' ? 'Send as unserviceable' : 'Send repair report'}
              </button>
              <button type="button" className="staff-repair-secondary" onClick={() => setConfirmation('')}>Keep editing</button>
            </section>
          </div>
        )}
      </div>
    </StaffLayout>
  )
}

export default StaffRepair
