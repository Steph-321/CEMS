import { useState } from 'react'
import { StaffIcon } from './StaffLayout.jsx'
import { getStatusStyle, normalizeStatus, STATUS_CONFIG } from './staffStatusConfig.js'

function StaffReportCard({ ticket, onView, needsAction = false }) {
  const [isPressed, setIsPressed] = useState(false)
  const status = normalizeStatus(ticket.status) || 'Unserviceable'
  const statusConfig = STATUS_CONFIG[status]
  const statusLabel = statusConfig.label
  const iconState = needsAction ? 'attention' : status.toLowerCase()
  const cardStateClass = `staff-report-card-status-${status.toLowerCase()}`

  return (
    <article className={`staff-report-card ${cardStateClass}`} style={getStatusStyle(status)}>
      <div className="staff-report-card-top">
        <span className="staff-report-ident">
          <span className={`staff-report-type-icon ${iconState}`} style={getStatusStyle(status)}><StaffIcon name={needsAction ? 'bell' : 'inventory'} /></span>
          <span className="staff-report-id">{ticket.id}</span>
        </span>
        {needsAction ? (
          <span className="staff-report-severity">{ticket.severity} priority</span>
        ) : (
          <span className={`staff-report-status-badge ${status.toLowerCase()}`} style={getStatusStyle(status)}>{statusLabel}</span>
        )}
      </div>
      <h3>{ticket.asset}</h3>
      <p>{ticket.issue} · {ticket.assetId}</p>
      <div className="staff-report-card-bottom">
        {needsAction ? (
          <span className="staff-report-status" style={getStatusStyle(status)}><span />{statusLabel}</span>
        ) : (
          <span>{ticket.severity} priority</span>
        )}
        <small>{ticket.date}</small>
      </div>
      <button className={`staff-report-view${isPressed ? ' is-pressed' : ''}`} type="button" onClick={() => {
        if (isPressed) return
        setIsPressed(true)
        window.setTimeout(() => { setIsPressed(false); onView(ticket.id) }, 90)
      }} aria-label={`View report ${ticket.id}`}>
        View report <span aria-hidden="true">→</span>
      </button>
    </article>
  )
}

export default StaffReportCard
