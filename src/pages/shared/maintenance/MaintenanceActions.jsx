import { useEffect, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { PhotoInput } from '../Photo.jsx'

const emptyRepair = { actionPerformed: '', repairSteps: '', partsReplaced: '', repairCost: '', proposedOutcome: 'Repaired', unserviceableReason: '', evidenceFileName: '' }

/**
 * The action panel on a request, showing only what the signed-in role may do at the current status.
 * Every action calls the API, which re-checks role, department and status.
 */
function MaintenanceActions({ request, latestReport, isSuperAdmin, onDone }) {
  const status = request.requestStatus
  const [staffOptions, setStaffOptions] = useState([])
  const [staffUserId, setStaffUserId] = useState('')
  const [note, setNote] = useState('')
  const [repair, setRepair] = useState(emptyRepair)
  const [open, setOpen] = useState('') // '' | 'repair' | 'return' | 'cancel'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const canAssign = !isSuperAdmin && ['Unassigned', 'Assigned', 'In Progress'].includes(status)

  useEffect(() => {
    if (!canAssign) return undefined
    let cancelled = false
    apiFetch(`/maintenance/${request.requestId}/staff-options`)
      .then((list) => { if (!cancelled) setStaffOptions(list) })
      .catch(() => { if (!cancelled) setStaffOptions([]) })
    return () => { cancelled = true }
  }, [canAssign, request.requestId])

  const run = async (path, body, message) => {
    setBusy(true)
    setError('')
    try {
      await apiFetch(`/maintenance/${request.requestId}/${path}`, { method: 'POST', body })
      setOpen('')
      setNote('')
      setRepair(emptyRepair)
      await onDone(message)
    } catch (actionError) {
      setError(actionError.message)
    } finally {
      setBusy(false)
    }
  }

  if (isSuperAdmin) {
    return (
      <section className="admin-panel">
        <div className="form-section-title">Oversight</div>
        {status === 'Unassigned' ? (
          <>
            <p className="form-note">This request has no technician assigned. Assigning is the department Administrator's job; you can remind them.</p>
            {error && <p className="save-error" role="alert">{error}</p>}
            <button className="primary-action full-action" disabled={busy} onClick={() => run('notify-admin', undefined, `The ${request.departmentCode} administrators were notified.`)}>
              Notify {request.departmentCode} administrator
            </button>
          </>
        ) : (
          <p className="form-note">View only. The {request.departmentCode} Administrator manages this request.</p>
        )}
      </section>
    )
  }

  const closed = ['Completed', 'Unserviceable', 'Cancelled'].includes(status)
  if (closed) {
    return <section className="admin-panel"><div className="form-section-title">Closed</div><p className="form-note">This request is {status.toLowerCase()}. Its history is kept for reports and audits.</p></section>
  }

  return (
    <section className="admin-panel maintenance-actions">
      <div className="form-section-title">Next step</div>
      {error && <p className="save-error" role="alert">{error}</p>}

      {canAssign && (
        <form className="admin-form" onSubmit={(event) => { event.preventDefault(); run('assign', { staffUserId: Number(staffUserId), note }, 'Technician assigned.') }}>
          <label>{request.assignedTo ? `Reassign (now: ${request.assignedTo})` : 'Assign a technician'}
            <select value={staffUserId} onChange={(event) => setStaffUserId(event.target.value)} required>
              <option value="">Select a technician</option>
              {staffOptions.filter((staff) => staff.userId !== request.assignedStaffUserId).map((staff) => (
                <option key={staff.userId} value={staff.userId}>{staff.fullName} · {staff.openTasks} open task{staff.openTasks === 1 ? '' : 's'}</option>
              ))}
            </select>
          </label>
          {staffOptions.length === 0 && <p className="form-note">No active technicians in {request.departmentCode} yet. Create one in User Management.</p>}
          <label>Note for the technician (optional)<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} /></label>
          <button className="primary-action" disabled={busy || !staffUserId}>{request.assignedTo ? 'Reassign' : 'Assign'}</button>
        </form>
      )}

      {['Assigned', 'In Progress'].includes(status) && (
        <>
          <hr className="admin-rule" />
          <button type="button" className="secondary-action" onClick={() => setOpen(open === 'repair' ? '' : 'repair')} aria-expanded={open === 'repair'}>
            {open === 'repair' ? 'Close repair report' : 'Record repair report'}
          </button>
          <p className="form-note">Normally the technician submits this. Record it yourself if the work was done by someone outside the system.</p>
          {open === 'repair' && (
            <form className="admin-form" onSubmit={(event) => {
              event.preventDefault()
              run('repair-report', { ...repair, repairCost: repair.repairCost === '' ? null : Number(repair.repairCost), evidenceFileName: repair.evidenceFileName || null }, 'Repair report recorded. It is now waiting for your review.')
            }}>
              <label>Action performed *<input value={repair.actionPerformed} onChange={(event) => setRepair({ ...repair, actionPerformed: event.target.value })} maxLength={150} required /></label>
              <label>Steps taken<textarea value={repair.repairSteps} onChange={(event) => setRepair({ ...repair, repairSteps: event.target.value })} /></label>
              <label>Parts replaced<input value={repair.partsReplaced} onChange={(event) => setRepair({ ...repair, partsReplaced: event.target.value })} /></label>
              <label>Repair cost (₱)<input type="number" min="0" step="0.01" value={repair.repairCost} onChange={(event) => setRepair({ ...repair, repairCost: event.target.value })} /></label>
              <label>Result *<select value={repair.proposedOutcome} onChange={(event) => setRepair({ ...repair, proposedOutcome: event.target.value })}><option>Repaired</option><option>Unserviceable</option></select></label>
              {repair.proposedOutcome === 'Unserviceable' && (
                <label>Why it cannot be repaired *<input value={repair.unserviceableReason} onChange={(event) => setRepair({ ...repair, unserviceableReason: event.target.value })} required /></label>
              )}
              <PhotoInput label="Evidence photo (optional)" onChange={(evidenceFileName) => setRepair((current) => ({ ...current, evidenceFileName }))} />
              <button className="primary-action" disabled={busy}>Submit repair report</button>
            </form>
          )}
        </>
      )}

      {status === 'For Review' && (
        <>
          <p className="form-note">
            Check the repair report{latestReport ? ` (proposed: ${latestReport.maintenanceStatus === 'Unserviceable' ? 'Unserviceable' : 'Repaired'})` : ''}.
            Closing updates the equipment's status automatically.
          </p>
          <label className="admin-form">Note (optional)<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} /></label>
          <div className="action-row">
            <button className="primary-action" disabled={busy} onClick={() => run('close', { outcome: 'Completed', note }, 'Closed as Completed. The equipment is Available again.')}>Approve · Completed</button>
            <button className="secondary-action" disabled={busy} onClick={() => run('close', { outcome: 'Unserviceable', note }, 'Closed as Unserviceable. The equipment is Out of Service.')}>Mark Unserviceable</button>
            <button className="secondary-action" disabled={busy || !note.trim()} title={note.trim() ? '' : 'Write what needs correcting in the note first'} onClick={() => run('return', { note }, 'Returned to the technician.')}>Return to technician</button>
          </div>
        </>
      )}

      {['Unassigned', 'Assigned', 'In Progress'].includes(status) && (
        <>
          <hr className="admin-rule" />
          {open === 'cancel' ? (
            <form className="admin-form" onSubmit={(event) => { event.preventDefault(); run('cancel', { note }, 'Request cancelled.') }}>
              <label>Reason for cancelling *<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} required /></label>
              <div className="action-row">
                <button type="button" className="secondary-action" onClick={() => setOpen('')}>Keep request</button>
                <button className="primary-action" disabled={busy}>Cancel request</button>
              </div>
            </form>
          ) : (
            <button type="button" className="table-action" onClick={() => setOpen('cancel')}>Cancel this request…</button>
          )}
        </>
      )}
    </section>
  )
}

export default MaintenanceActions
