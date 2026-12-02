import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import StaffLayout, { StaffIcon } from './StaffLayout.jsx'
import StaffReportCard from './StaffReportCard.jsx'
import EquipmentUpdateButton from './EquipmentUpdateButton.jsx'
import { useStaffData } from './useStaffData.js'
import { getStatusStyle, normalizeStatus, STATUS_CONFIG } from './staffStatusConfig.js'
import { apiFetch } from '../../api/client.js'
import { getCurrentUser } from '../auth/localAuth.js'
import { downloadReportPdf } from '../../utils/reportPdf.js'

const segments = [['mine', 'Assigned to me'], ['reported', 'Reported by me'], ['all', 'All requests']]
const finishedStatuses = ['For Review', 'Completed', 'Unserviceable']
const when = (value) => (value ? new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—')

/** The staff member's repair work: what is assigned to them, what they reported, and everything in their department. */
function Notifications({ setPath, reportId }) {
  const { assets: equipmentList, tasks: tickets } = useStaffData()
  const me = getCurrentUser()
  const [segment, setSegment] = useState('mine')
  const [history, setHistory] = useState([])
  const needsAction = tickets.filter((ticket) => ticket.actionable)
  const listed = tickets
    .filter((ticket) => !ticket.actionable)
    .filter((ticket) => segment === 'all' || (segment === 'reported' ? ticket.reporter === me?.name : finishedStatuses.includes(ticket.status) && ticket.technician === me?.name))
    .sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt))
  const selectedReport = tickets.find((ticket) => ticket.id === reportId)
  const selectedEquipment = selectedReport && equipmentList.find((asset) => asset.id === selectedReport.assetId)

  const navigate = useCallback((path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }, [setPath])

  const viewReport = (ticketId) => navigate(`/staff/notifications/${ticketId}`)
  const openRepairDetails = (ticketId) => navigate(`/staff/repair/${ticketId}`)
  const closeReport = useCallback(() => navigate('/staff/notifications'), [navigate])

  // Status history of the open request (GET /api/maintenance/{id}).
  useEffect(() => {
    if (!selectedReport?.requestId) return undefined
    let cancelled = false
    apiFetch(`/maintenance/${selectedReport.requestId}`)
      .then((detail) => { if (!cancelled) setHistory(detail?.history || []) })
      .catch(() => { if (!cancelled) setHistory([]) })
    return () => { cancelled = true }
  }, [selectedReport?.requestId])

  useEffect(() => {
    if (!reportId) return undefined
    const onKeyDown = (event) => { if (event.key === 'Escape') closeReport() }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [reportId, closeReport])

  const exportReportLog = () => {
    if (!selectedReport) return
    downloadReportPdf(`${selectedReport.id}-request.pdf`, {
      title: 'Maintenance Request',
      subtitle: `${selectedReport.id}  |  ${selectedReport.asset}`,
      meta: [
        ['Request', selectedReport.id],
        ['Item', `${selectedReport.asset} (${selectedReport.assetId})`],
        ['Status', STATUS_CONFIG[selectedReport.status]?.label || selectedReport.status],
        ['Generated', new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })],
      ],
      preparedBy: me?.name || '',
      summary: [
        ['Issue', selectedReport.issue, selectedReport.severity],
        ['Reported by', selectedReport.reporter, selectedReport.date],
        ['Technician', selectedReport.technician, ''],
      ],
      note: selectedReport.description || 'No description given.',
      tables: [{ title: 'Status history', headers: ['Date', 'From', 'To', 'Note', 'By'], rows: history.map((row) => [when(row.changedAt), row.fromStatus || '—', row.toStatus, row.note || '—', row.changedBy || 'System']), empty: 'No status changes recorded.' }],
    })
  }

  const repairAction = selectedReport && (selectedReport.actionable
    ? <button type="button" className="staff-repair-details-button" onClick={() => openRepairDetails(selectedReport.id)}>Record repair<span aria-hidden="true">→</span></button>
    : finishedStatuses.includes(selectedReport.status)
      ? <button type="button" className="staff-repair-details-button" onClick={() => openRepairDetails(selectedReport.id)}>View repair<span aria-hidden="true">→</span></button>
      : <p className="staff-item-sheet-hint">{selectedReport.technician === 'Unassigned' ? 'Waiting for your administrator to assign this request.' : `Assigned to ${selectedReport.technician}.`}</p>)

  return (
    <StaffLayout setPath={setPath} activePath="notifications">
      <div className="staff-view-heading">
        <div>
          <h1>Tasks</h1>
          <p>Repairs assigned to you, and the problems you have reported.</p>
        </div>
      </div>

      <section className="staff-notice-section">
        <div className="staff-notice-heading">
          <h2>Needs action</h2>
          <span className="staff-notice-count">{needsAction.length}</span>
        </div>
        {needsAction.length ? (
          <div className="staff-report-list">
            {needsAction.map((ticket) => <StaffReportCard key={ticket.id} ticket={ticket} needsAction onView={viewReport} />)}
          </div>
        ) : (
          <div className="staff-notice-empty">
            <span className="staff-empty-icon"><StaffIcon name="bell" /></span>
            <strong>Nothing assigned to you right now</strong>
            <p>Repairs your administrator assigns to you appear here.</p>
          </div>
        )}
      </section>

      <section className="staff-notice-section staff-recent-section">
        <div className="staff-notice-heading">
          <h2>Requests</h2>
          <span className="staff-notice-total">{listed.length} {listed.length === 1 ? 'request' : 'requests'}</span>
        </div>
        <div className="staff-segments" role="group" aria-label="Show requests">
          {segments.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={segment === id} className={segment === id ? 'active' : ''} onClick={() => setSegment(id)}>{label}</button>
          ))}
        </div>
        {listed.length ? (
          <div className="staff-report-list">
            {listed.map((ticket) => <StaffReportCard key={ticket.id} ticket={ticket} onView={viewReport} />)}
          </div>
        ) : <p className="staff-item-log-empty">{segment === 'reported' ? 'You have not reported any problems yet.' : segment === 'mine' ? 'No finished repairs by you yet.' : 'No requests in your department.'}</p>}
      </section>

      <button className="staff-notice-cta" type="button" onClick={() => navigate('/staff/scan')}>
        <StaffIcon name="scan" />
        Report a problem
      </button>
      {reportId && createPortal(
        <div className="staff-report-view-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) closeReport() }}>
          <section className="staff-report-view-modal" role="dialog" aria-modal="true" aria-labelledby="staff-report-view-modal-title">
            <button type="button" className="staff-repair-modal-close" aria-label="Close request details" onClick={closeReport} autoFocus>×</button>
            {selectedReport ? (
              <>
                <h2 className="staff-report-modal-reveal" id="staff-report-view-modal-title">Request details</h2>
                <p className="staff-report-view-modal-reference">{selectedReport.id} · Reported {selectedReport.date}</p>

                <section className="staff-report-detail-card staff-report-modal-reveal" style={getStatusStyle(selectedReport.status)}>
                  <div className="staff-report-card-top">
                    <span className="staff-report-id">{selectedReport.id}</span>
                    <span className="staff-report-status-badge" style={getStatusStyle(selectedReport.status)}>
                      {STATUS_CONFIG[normalizeStatus(selectedReport.status)]?.label || selectedReport.status}
                    </span>
                  </div>
                  <h3>{selectedReport.asset}</h3>
                  <p>{selectedReport.issue} · {selectedReport.assetId}</p>
                  <div className="staff-report-detail-description">
                    <span>Reported details</span>
                    <p>{selectedReport.description || 'No description given.'}</p>
                  </div>
                </section>

                <section className="staff-report-detail-card staff-report-status-card staff-report-modal-reveal">
                  <div className="staff-report-detail-fields">
                    <div><span>Severity</span><strong>{selectedReport.severity}</strong></div>
                    <div><span>Reported by</span><strong>{selectedReport.reporter}</strong></div>
                    <div><span>Technician</span><strong>{selectedReport.technician}</strong></div>
                    <div><span>Reported</span><strong>{selectedReport.date}</strong></div>
                    {selectedEquipment && <div><span>Item status</span><strong>{STATUS_CONFIG[selectedEquipment.status]?.label || selectedEquipment.status}</strong></div>}
                  </div>
                  {history.length > 0 && (
                    <ol className="staff-item-log-list">
                      {history.map((row, index) => (
                        <li key={index}><strong>{STATUS_CONFIG[row.toStatus]?.label || row.toStatus}</strong>{row.note && <p>{row.note}</p>}<small>{when(row.changedAt)} · {row.changedBy || 'System'}</small></li>
                      ))}
                    </ol>
                  )}
                </section>

                <div className="staff-report-view-modal-actions staff-report-modal-reveal">
                  {repairAction}
                  {selectedEquipment && (
                    <EquipmentUpdateButton
                      asset={selectedEquipment}
                      className="staff-task-update-button"
                      label="Item details"
                      relatedTasks={tickets.filter((ticket) => ticket.assetId === selectedReport.assetId)}
                      onOpenRepair={openRepairDetails}
                    />
                  )}
                  <button type="button" className="staff-report-export-button" onClick={exportReportLog}>Export (PDF)</button>
                </div>
              </>
            ) : (
              <div className="staff-report-not-found">
                <span className="staff-empty-icon"><StaffIcon name="bell" /></span>
                <h2 id="staff-report-view-modal-title">Request not found</h2>
                <p>This request is not in your department, or it is still loading.</p>
              </div>
            )}
          </section>
        </div>,
        document.body
      )}
    </StaffLayout>
  )
}

export default Notifications
