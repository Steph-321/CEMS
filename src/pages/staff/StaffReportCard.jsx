import { StaffIcon } from './StaffLayout.jsx'
import { getStatusStyle, normalizeStatus, STATUS_CONFIG } from './staffStatusConfig.js'

function StaffReportCard({ ticket, onView, needsAction = false }) {
  const status = normalizeStatus(ticket.status) || 'Unserviceable'
  const statusLabel = STATUS_CONFIG[status].label
  const slug = status.toLowerCase().replaceAll(' ', '-')

  return (
    <article className={`staff-report-card staff-report-card-status-${slug}`} style={getStatusStyle(status)}>
      <div className="staff-report-card-top">
        <span className="staff-report-ident">
          <span className={`staff-report-type-icon ${needsAction ? 'attention' : slug}`} style={getStatusStyle(status)}><StaffIcon name={needsAction ? 'bell' : 'inventory'} /></span>
          <span className="staff-report-id">{ticket.id}</span>
        </span>
        <span className={`staff-report-status-badge ${slug}`} style={getStatusStyle(status)}>{statusLabel}</span>
      </div>
      <h3>{ticket.asset}</h3>
      <p>{ticket.issue} · {ticket.assetId}</p>
      <div className="staff-report-card-bottom">
        <span>{ticket.severity} priority</span>
        <small>{ticket.date}</small>
      </div>
      <button className="staff-report-view" type="button" onClick={() => onView(ticket.id)} aria-label={`View request ${ticket.id}`}>
        View request <span aria-hidden="true">→</span>
      </button>
    </article>
  )
}

export default StaffReportCard
