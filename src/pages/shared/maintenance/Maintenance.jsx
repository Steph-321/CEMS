import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { formatPeso } from '../equipment/equipmentForm.js'
import { formatDateTime, readSignedInUser } from '../users/userHelpers.js'
import { PhotoInput, StoredPhoto } from '../Photo.jsx'
import { loadSettings } from '../systemSettings.js'
import MaintenanceActions from './MaintenanceActions.jsx'
import { daysSince, departmentSummary, isOverdue, issueCategories, overdueAfterDays, queueTabs, severities, severityBadge, statusBadge } from './maintenanceDisplay.js'

const emptyReport = { equipmentId: '', issueCategory: 'Hardware Failure', severity: 'Medium', description: '', photoFileName: '' }

/**
 * Maintenance requests from the database.
 * Administrator: own department; reports, assigns, reviews and closes.
 * SuperAdmin: every department, view only, plus "Notify administrator" on unassigned requests.
 */
function Maintenance({ Layout, setPath, requestId }) {
  const isSuperAdmin = readSignedInUser()?.role === 'SuperAdmin'
  // Each request has its own address (/admin/maintenance/12), so Back, bookmarks and notifications work.
  const listPath = isSuperAdmin ? '/superadmin/maintenance' : '/admin/maintenance'
  const go = (path) => { window.history.pushState({}, '', path); setPath(path) }

  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [tab, setTab] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('tab')
    return queueTabs.some(([name]) => name === requested) ? requested : 'Unassigned'
  })
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState('All severities')
  const [department, setDepartment] = useState('All departments')
  const [formOpen, setFormOpen] = useState(false)
  const mode = requestId ? 'detail' : formOpen ? 'report' : 'list'
  const [detail, setDetail] = useState(null)
  const [overdueDays, setOverdueDays] = useState(overdueAfterDays)
  const [equipment, setEquipment] = useState([])
  const [report, setReport] = useState(emptyReport)
  const [saving, setSaving] = useState(false)
  const [departmentCodes, setDepartmentCodes] = useState([])

  useEffect(() => {
    let cancelled = false
    apiFetch('/maintenance')
      .then((list) => { if (!cancelled) setRequests(list) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    // The SuperAdmin's overview lists every active department, including ones with no requests.
    if (isSuperAdmin) {
      apiFetch('/department')
        .then((list) => { if (!cancelled) setDepartmentCodes(list.filter((item) => !item.isArchived && item.isActive).map((item) => item.code)) })
        .catch(() => {})
    }
    loadSettings().then((settings) => { if (!cancelled) setOverdueDays(settings.unassignedOverdueDays) }).catch(() => {})
    return () => { cancelled = true }
  }, [isSuperAdmin])

  useEffect(() => {
    if (!requestId) return undefined
    let cancelled = false
    apiFetch(`/maintenance/${requestId}`)
      .then((result) => { if (!cancelled) setDetail(result) })
      .catch((loadError) => { if (!cancelled) { setDetail(null); setError(loadError.message) } })
    return () => { cancelled = true }
  }, [requestId])

  const refreshList = async () => setRequests(await apiFetch('/maintenance'))

  const departments = useMemo(() => [...new Set([...departmentCodes, ...requests.map((request) => request.departmentCode)])].sort(), [departmentCodes, requests])
  const summary = useMemo(() => departmentSummary(departments, requests, overdueDays), [departments, requests, overdueDays])
  const focusDepartment = (row) => {
    setDepartment(row.code)
    setTab(row.unassigned ? 'Unassigned' : row.forReview ? 'For review' : 'In repair')
  }
  const inTab = (request, name) => queueTabs.find(([label]) => label === name)[1].includes(request.requestStatus)
  const visible = useMemo(() => requests.filter((request) => {
    const query = search.trim().toLowerCase()
    return inTab(request, tab)
      && (!query || [request.requestCode, request.assetCode, request.equipmentName, request.description, request.assignedTo]
        .some((value) => value?.toLowerCase().includes(query)))
      && (severity === 'All severities' || request.severity === severity)
      && (department === 'All departments' || request.departmentCode === department)
  }), [requests, tab, search, severity, department])

  const openDetail = (id, message = '') => {
    setError('')
    setNotice(message)
    setFormOpen(false)
    if (String(id) !== String(requestId)) {
      setDetail(null)
      go(`${listPath}/${id}`)
    }
  }

  const afterAction = async (message) => {
    await refreshList()
    setDetail(await apiFetch(`/maintenance/${detail.request.requestId}`))
    setNotice(message)
  }

  const notifyFromList = async (request) => {
    setError('')
    try {
      const result = await apiFetch(`/maintenance/${request.requestId}/notify-admin`, { method: 'POST' })
      setNotice(`${request.requestCode}: reminded ${result.notified} ${request.departmentCode} administrator${result.notified === 1 ? '' : 's'}.`)
    } catch (notifyError) {
      setError(notifyError.message)
    }
  }

  const startReport = async () => {
    setError('')
    setNotice('')
    setReport(emptyReport)
    try {
      const list = await apiFetch('/equipment')
      setEquipment(list.filter((asset) => !asset.isArchived).sort((a, b) => a.assetCode.localeCompare(b.assetCode)))
      setFormOpen(true)
    } catch (loadError) {
      setError(loadError.message)
    }
  }

  const submitReport = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const created = await apiFetch('/maintenance', { method: 'POST', body: { ...report, equipmentId: Number(report.equipmentId), photoFileName: report.photoFileName || null } })
      await refreshList()
      setTab('Unassigned')
      openDetail(created.requestId, `${created.requestCode} was submitted. Assign a technician below.`)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const backToList = () => {
    setFormOpen(false)
    setNotice('')
    setError('')
    if (requestId) go(listPath)
  }
  const selected = detail && String(detail.request.requestId) === String(requestId) ? detail.request : null
  const header = {
    list: { title: 'Maintenance', subtitle: isSuperAdmin ? 'Maintenance requests across all departments' : 'Report, assign and review repairs in your department' },
    report: { title: 'Report a Problem', subtitle: 'Creates a maintenance request for equipment in your department', onBack: backToList },
    detail: { title: selected ? `${selected.requestCode} · ${selected.equipmentName}` : 'Request', subtitle: selected ? `${selected.assetCode} · ${selected.departmentCode} · ${selected.requestStatus}` : '', onBack: backToList },
  }[mode]

  return (
    <Layout
      setPath={setPath}
      active="maintenance"
      title={header.title}
      subtitle={header.subtitle}
      onBack={header.onBack}
      actions={mode === 'list' && !isSuperAdmin && <button className="primary-action" onClick={startReport}>＋ Report a problem</button>}
    >
      {notice && <p className="save-message" role="status">{notice}</p>}
      {error && <p className="save-error" role="alert">{error}</p>}

      {mode === 'list' && isSuperAdmin && (
        <section className="admin-panel department-overview">
          <div className="panel-heading"><div><h2>Departments at a glance</h2><p>Open work per department. Requests unassigned for {overdueDays}+ days are overdue; select a department to see them.</p></div></div>
          <div className="data-table">
            <table>
              <thead><tr><th>DEPARTMENT</th><th>OPEN</th><th>UNASSIGNED</th><th>OVERDUE</th><th>FOR REVIEW</th><th>LONGEST WAIT</th></tr></thead>
              <tbody>{summary.map((row) => (
                <tr key={row.code} className={row.overdue ? 'row-overdue' : undefined}>
                  <td><button className="table-action" onClick={() => focusDepartment(row)} aria-label={`Show ${row.code} requests`}>{row.code}</button></td>
                  <td>{row.open}</td>
                  <td>{row.unassigned}</td>
                  <td>{row.overdue ? <span className="status-badge overdue">{row.overdue} overdue</span> : 0}</td>
                  <td>{row.forReview}</td>
                  <td>{row.oldestWaitDays === null ? '—' : `${row.oldestWaitDays} day${row.oldestWaitDays === 1 ? '' : 's'}`}</td>
                </tr>
              ))}</tbody>
            </table>
            {!summary.length && <div className="empty-state">{loading ? 'Loading…' : 'No departments yet.'}</div>}
          </div>
        </section>
      )}

      {mode === 'list' && (
        <section className="admin-panel">
          <div className="maintenance-toolbar">
            <div className="status-tabs" role="tablist" aria-label="Request status">
              {queueTabs.map(([name]) => (
                <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>
                  {name} ({requests.filter((request) => inTab(request, name)).length})
                </button>
              ))}
            </div>
          </div>
          <div className="table-toolbar">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search code, equipment, technician…" aria-label="Search requests" />
            {isSuperAdmin && (
              <select value={department} onChange={(event) => setDepartment(event.target.value)} aria-label="Filter by department">
                <option>All departments</option>
                {departments.map((code) => <option key={code}>{code}</option>)}
              </select>
            )}
            <select value={severity} onChange={(event) => setSeverity(event.target.value)} aria-label="Filter by severity">
              <option>All severities</option>
              {severities.map((option) => <option key={option}>{option}</option>)}
            </select>
          </div>
          <div className="data-table">
            <table>
              <thead><tr><th>REQUEST</th><th>EQUIPMENT</th>{isSuperAdmin && <th>DEPT</th>}<th>ISSUE</th><th>STATUS</th><th>ASSIGNED TO</th><th>SUBMITTED</th><th></th></tr></thead>
              <tbody>{visible.map((request) => (
                <tr key={request.requestId} className={isOverdue(request, overdueDays) ? 'row-overdue' : undefined}>
                  <td><button className="table-action" onClick={() => openDetail(request.requestId)}>{request.requestCode}</button></td>
                  <td><strong>{request.equipmentName}</strong><br /><small>{request.assetCode}{request.location ? ` · ${request.location}` : ''}</small></td>
                  {isSuperAdmin && <td>{request.departmentCode}</td>}
                  <td>{request.issueCategory}<br /><span className={`status-badge ${severityBadge(request.severity)}`}>{request.severity}</span></td>
                  <td><span className={`status-badge ${statusBadge(request.requestStatus)}`}>{request.requestStatus}</span>
                    {request.requestStatus === 'Unassigned' && (
                      <><br />{isOverdue(request, overdueDays)
                        ? <span className="status-badge overdue">Overdue · {daysSince(request.submittedAt)} days</span>
                        : <small>waiting {daysSince(request.submittedAt)} day{daysSince(request.submittedAt) === 1 ? '' : 's'}</small>}</>
                    )}
                  </td>
                  <td>{request.assignedTo || '—'}</td>
                  <td>{formatDateTime(request.submittedAt)}<br /><small>by {request.reportedBy || 'unknown'}</small></td>
                  <td>
                    <div className="row-actions">
                      <button className="secondary-action" onClick={() => openDetail(request.requestId)}>View</button>
                      {isSuperAdmin && request.requestStatus === 'Unassigned' && (
                        <button className="primary-action" onClick={() => notifyFromList(request)}>Notify admin</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}</tbody>
            </table>
            {!visible.length && <div className="empty-state">{loading ? 'Loading requests…' : `No ${tab.toLowerCase()} requests.`}</div>}
          </div>
        </section>
      )}

      {mode === 'report' && (
        <section className="admin-panel">
          <form className="admin-form" onSubmit={submitReport}>
            <div className="admin-form-grid">
              <label className="form-span-2">Equipment *
                <select value={report.equipmentId} onChange={(event) => setReport({ ...report, equipmentId: event.target.value })} required>
                  <option value="">Select equipment</option>
                  {equipment.map((asset) => (
                    <option key={asset.equipmentId} value={asset.equipmentId}>{asset.assetCode} — {asset.equipmentName}{asset.location ? ` (${asset.location})` : ''} · {asset.availabilityStatus}</option>
                  ))}
                </select>
              </label>
              <label>Issue category *<select value={report.issueCategory} onChange={(event) => setReport({ ...report, issueCategory: event.target.value })}>{issueCategories.map((option) => <option key={option}>{option}</option>)}</select></label>
              <label>Severity *<select value={report.severity} onChange={(event) => setReport({ ...report, severity: event.target.value })}>{severities.map((option) => <option key={option}>{option}</option>)}</select></label>
              <label className="form-span-2">What is wrong? *<textarea value={report.description} onChange={(event) => setReport({ ...report, description: event.target.value })} maxLength={2000} placeholder="Describe the problem and when it started" required /></label>
              <PhotoInput className="form-span-2" onChange={(photoFileName) => setReport((current) => ({ ...current, photoFileName }))} />
            </div>
            <p className="form-note">Use this for problems reported in person or by phone. The department's Administrators are notified automatically.</p>
            <div className="form-actions">
              <button type="button" className="secondary-action" onClick={backToList}>Cancel</button>
              <button className="primary-action" disabled={saving}>{saving ? 'Submitting…' : 'Submit request'}</button>
            </div>
          </form>
        </section>
      )}

      {mode === 'detail' && !selected && !error && <section className="admin-panel"><div className="empty-state">Loading request…</div></section>}
      {mode === 'detail' && selected && (
        <div className="two-column-layout">
          <div className="maintenance-detail-main">
            <section className="admin-panel">
              <div className="detail-pairs">
                <div><span>Status</span><strong><span className={`status-badge ${statusBadge(selected.requestStatus)}`}>{selected.requestStatus}</span></strong></div>
                <div><span>Severity</span><strong><span className={`status-badge ${severityBadge(selected.severity)}`}>{selected.severity}</span></strong></div>
                <div><span>Equipment</span><strong>{selected.equipmentName} · {selected.assetCode}</strong></div>
                <div><span>Location</span><strong>{selected.location || 'Not recorded'} ({selected.departmentCode})</strong></div>
                <div><span>Issue</span><strong>{selected.issueCategory}</strong></div>
                <div><span>Assigned to</span><strong>{selected.assignedTo || 'Nobody yet'}</strong></div>
                <div><span>Reported</span><strong>{formatDateTime(selected.submittedAt)} by {selected.reportedBy || 'unknown'}</strong></div>
                <div><span>Closed</span><strong>{selected.closedAt ? formatDateTime(selected.closedAt) : 'Open'}</strong></div>
              </div>
              <div className="detail-description"><span>Problem description</span><p>{selected.description}</p></div>
              {detail.attachmentFileName && <div className="detail-description"><span>Photo from the report</span><StoredPhoto fileName={detail.attachmentFileName} alt={`Reported problem on ${selected.assetCode}`} /></div>}
              {detail.fromInspection && (
                <div className="detail-description">
                  <span>Opened by a failed inspection</span>
                  <p>{formatDateTime(detail.fromInspection.inspectedAt)} · {detail.fromInspection.outcome}{detail.fromInspection.conditionFound ? ` · condition ${detail.fromInspection.conditionFound}` : ''}</p>
                  {detail.fromInspection.findings && <p>{detail.fromInspection.findings}</p>}
                  <button type="button" className="table-action" onClick={() => go(`${listPath.replace('/maintenance', '/inspections')}?inspection=${detail.fromInspection.inspectionId}`)}>View the inspection</button>
                </div>
              )}
            </section>

            <section className="admin-panel">
              <div className="form-section-title">Repair reports</div>
              {detail.repairReports.length === 0 && <p className="form-note">No repair report submitted yet.</p>}
              {detail.repairReports.map((log, index) => (
                <div className="repair-report" key={log.maintenanceLogId}>
                  <strong>{log.actionPerformed}</strong>
                  <small>{index === 0 ? 'Latest' : 'Earlier submission'} · {log.technician || 'Unknown'} · {formatDateTime(log.completedAt)} · proposed {log.maintenanceStatus === 'Unserviceable' ? 'Unserviceable' : 'Repaired'}</small>
                  {log.repairSteps && <p>{log.repairSteps}</p>}
                  <div className="detail-pairs">
                    <div><span>Parts replaced</span><strong>{log.partsReplaced || 'None recorded'}</strong></div>
                    <div><span>Repair cost</span><strong>{log.repairCost != null ? formatPeso(log.repairCost) : 'Not recorded'}</strong></div>
                  </div>
                  {log.unserviceableReason && <p className="form-note">Why unserviceable: {log.unserviceableReason}</p>}
                  {log.evidenceFileName && <StoredPhoto fileName={log.evidenceFileName} alt={`Repair evidence for ${selected.requestCode}`} />}
                </div>
              ))}
            </section>
          </div>

          <div className="maintenance-detail-side">
            <MaintenanceActions
              key={`${selected.requestId}-${selected.requestStatus}-${selected.assignedStaffUserId}`}
              request={selected}
              latestReport={detail.repairReports[0]}
              isSuperAdmin={isSuperAdmin}
              onDone={afterAction}
            />
            <section className="admin-panel">
              <div className="form-section-title">Status history</div>
              <ol className="status-timeline">
                {detail.history.map((entry, index) => (
                  <li key={index}>
                    <strong>{entry.fromStatus && entry.fromStatus !== entry.toStatus ? `${entry.fromStatus} → ${entry.toStatus}` : entry.toStatus}</strong>
                    <span>{entry.note}</span>
                    <small>{entry.changedBy || 'System'} · {formatDateTime(entry.changedAt)}</small>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </div>
      )}
    </Layout>
  )
}

export default Maintenance
