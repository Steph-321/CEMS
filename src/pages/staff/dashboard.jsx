import { useEffect, useMemo, useState } from 'react'
import StaffLayout, { StaffIcon } from './StaffLayout.jsx'
import StaffReportCard from './StaffReportCard.jsx'
import { useStaffData } from './useStaffData.js'
import { getCurrentUser } from '../auth/localAuth.js'
import { normalizeStatus, STATUS_CONFIG } from './staffStatusConfig.js'
import { dateKey, formatDate, isInspectionSchedule } from './scheduler/scheduleDateUtils.js'
import {
  calendarCreateRequestStorageKey,
  focusScheduleStorageKey,
  readScheduleNotifications,
  readScheduleList,
  scheduleListEvent,
  scheduleNotificationsEvent,
  scheduleNotificationsStorageKey,
  scheduleStorageKey,
} from './scheduler/scheduleNotifications.js'
import {
  getEquipmentHealthBreakdown,
  inventoryHealthFilterStorageKey,
} from './equipmentHealth.js'

function Dashboard({ setPath }) {
  const { assets, tasks: tickets } = useStaffData()
  const [schedules, setSchedules] = useState(readScheduleList)
  const [scheduleNotifications, setScheduleNotifications] = useState(readScheduleNotifications)
  const todayKey = dateKey(new Date())
  const inspectionSchedules = useMemo(() => schedules
    .filter((schedule) => isInspectionSchedule(schedule) && schedule.status !== 'Cancelled')
    .sort((first, second) => first.date.localeCompare(second.date) || first.start.localeCompare(second.start)), [schedules])
  const overdueInspections = inspectionSchedules.filter((schedule) => schedule.date < todayKey && schedule.status !== 'Completed')
  const upcomingInspections = inspectionSchedules
    .filter((schedule) => schedule.date >= todayKey && schedule.status !== 'Completed')
    .slice(0, 3)
  const healthBreakdown = useMemo(
    () => getEquipmentHealthBreakdown(assets, schedules),
    [assets, schedules],
  )
  const inventoryLocationCount = new Set(assets.map((asset) => asset.location).filter(Boolean)).size
  const firstName = getCurrentUser()?.name?.trim().split(/\s+/)[0]
  const today = new Date()
  const todayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(today)
  const todayDateTime = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const needsAction = tickets.filter((ticket) => STATUS_CONFIG[normalizeStatus(ticket.status)]?.needsAction)
  const recentReports = [...tickets]
    .filter((ticket) => !STATUS_CONFIG[normalizeStatus(ticket.status)]?.needsAction)
    .sort((first, second) => new Date(second.date) - new Date(first.date))

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const viewReport = (ticketId) => navigate(`/staff/notifications/${ticketId}`)

  useEffect(() => {
    const syncSchedules = (event) => {
      setSchedules(Array.isArray(event.detail?.schedules) ? event.detail.schedules : readScheduleList())
    }
    const syncNotifications = (event) => {
      setScheduleNotifications(Array.isArray(event.detail?.notifications) ? event.detail.notifications : readScheduleNotifications())
    }
    const onStorage = (event) => {
      if (event.key === scheduleStorageKey) setSchedules(readScheduleList())
      if (event.key === scheduleNotificationsStorageKey) setScheduleNotifications(readScheduleNotifications())
    }
    window.addEventListener(scheduleListEvent, syncSchedules)
    window.addEventListener(scheduleNotificationsEvent, syncNotifications)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(scheduleListEvent, syncSchedules)
      window.removeEventListener(scheduleNotificationsEvent, syncNotifications)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const scheduleInspection = () => {
    localStorage.setItem(calendarCreateRequestStorageKey, 'inspection')
    navigate('/staff/calendar')
  }

  const openReportForm = () => {
    sessionStorage.setItem('cems-scan-open-report', 'true')
    navigate('/staff/scan')
  }

  const openInventoryHealth = (filter) => {
    sessionStorage.setItem(inventoryHealthFilterStorageKey, filter)
    navigate('/staff/inventory')
  }

  const viewInspection = (schedule) => {
    localStorage.setItem(focusScheduleStorageKey, schedule.id)
    navigate('/staff/calendar')
    window.dispatchEvent(new CustomEvent('cems-calendar-focus-schedule', {
      detail: { scheduleId: schedule.id },
    }))
  }

  const activityItems = useMemo(() => {
    const entries = []
    const addEntry = (entry, timestampValue) => {
      const timestamp = Date.parse(timestampValue || '')
      if (!Number.isFinite(timestamp)) return
      entries.push({ ...entry, timestamp })
    }

    tickets.forEach((ticket) => {
      if (ticket.createdAt) {
        addEntry({
          id: `ticket-created-${ticket.id}`,
          title: 'Equipment issue reported',
          description: `${ticket.id} · ${ticket.asset}`,
          icon: 'inventory',
          path: `/staff/notifications/${ticket.id}`,
        }, ticket.createdAt)
      } else if (!ticket.updatedAt) {
        addEntry({
          id: `ticket-recorded-${ticket.id}`,
          title: 'Maintenance report recorded',
          description: `${ticket.id} · ${ticket.asset}`,
          icon: 'inventory',
          path: `/staff/notifications/${ticket.id}`,
        }, ticket.date)
      }

      if (ticket.updatedAt) {
        const statusAction = ticket.status === 'Assigned'
          ? 'Maintenance task assigned'
          : ticket.status === 'Completed'
            ? 'Maintenance task completed'
            : `Task status changed to ${ticket.status}`
        addEntry({
          id: `ticket-updated-${ticket.id}`,
          title: statusAction,
          description: `${ticket.id} · ${ticket.asset}`,
          icon: ticket.status === 'Completed' ? 'calendar' : 'inventory',
          path: `/staff/notifications/${ticket.id}`,
        }, ticket.updatedAt)
      }
    })

    assets.forEach((asset) => {
      if (!asset.updatedAt) return
      const matchingTaskUpdate = tickets.some((ticket) => (
        ticket.assetId === asset.id && ticket.updatedAt === asset.updatedAt
      ))
      if (matchingTaskUpdate) return
      addEntry({
        id: `asset-updated-${asset.id}`,
        title: 'Equipment status updated',
        description: `${asset.id} · ${asset.name} · ${asset.reportStatus || asset.status}`,
        icon: 'computer',
        path: `/staff/inventory/${asset.id}`,
      }, asset.updatedAt)
    })

    scheduleNotifications
      .filter((notification) => notification.type === 'changes' || notification.type === 'overdue')
      .forEach((notification) => addEntry({
        id: `schedule-notification-${notification.id}`,
        title: notification.title,
        description: notification.message,
        icon: notification.type === 'overdue' ? 'bell' : 'calendar',
        scheduleId: notification.scheduleId,
      }, notification.createdAt))

    return entries.sort((first, second) => second.timestamp - first.timestamp).slice(0, 6)
  }, [assets, tickets, scheduleNotifications])

  const openActivity = (activity) => {
    if (activity.scheduleId) {
      const schedule = schedules.find((item) => item.id === activity.scheduleId)
      if (schedule) viewInspection(schedule)
      return
    }
    navigate(activity.path)
  }

  return (
    <StaffLayout setPath={setPath} activePath="dashboard">
      <section className="staff-welcome-card">
        <span className="staff-eyebrow">YOUR STAFF WORKSPACE</span>
        <h1>Good day{firstName ? `, ${firstName}` : ''}</h1>
        <p>Keep track of campus equipment and stay up to date.</p>
        <div className="staff-welcome-today">
          <span className="staff-welcome-date-icon"><StaffIcon name="calendar" /></span>
          <span><small>TODAY</small><time dateTime={todayDateTime}>{todayLabel}</time></span>
        </div>
        <span className="staff-welcome-orb" aria-hidden="true" />
      </section>

      <section className="staff-quick-actions" aria-label="Quick actions">
        <button type="button" className="staff-quick-action scan" onClick={() => navigate('/staff/scan')}>
          <span className="staff-quick-action-icon"><StaffIcon name="scan" /></span>
          <span><strong>Scan Equipment QR</strong><small>Find an asset instantly</small></span>
          <b aria-hidden="true">→</b>
        </button>
        <button type="button" className="staff-quick-action schedule" onClick={scheduleInspection}>
          <span className="staff-quick-action-icon"><StaffIcon name="calendar" /></span>
          <span><strong>Schedule Lab Inspection</strong><small>Plan a manual or quarterly check</small></span>
          <b aria-hidden="true">→</b>
        </button>
        <button type="button" className="staff-quick-action report" onClick={openReportForm}>
          <span className="staff-quick-action-icon"><StaffIcon name="inventory" /></span>
          <span><strong>Report Equipment Issue</strong><small>Log a repair or fault</small></span>
          <b aria-hidden="true">→</b>
        </button>
      </section>

      <section className="staff-report-metrics" aria-label="Report overview">
        <article className="staff-report-metric">
          <span className="staff-report-metric-icon"><StaffIcon name="inventory" /></span>
          <span><small>Total reports</small><strong>{tickets.length}</strong></span>
          <span className="staff-report-metric-accent" aria-hidden="true">↗</span>
        </article>
        <article className="staff-report-metric attention">
          <span className="staff-report-metric-icon"><StaffIcon name="bell" /></span>
          <span><small>Needs follow-up</small><strong>{needsAction.length}</strong></span>
          <span className="staff-report-metric-accent" aria-hidden="true">!</span>
        </article>
      </section>

      <section className="staff-notice-section staff-schedule-dashboard-section">
        <div className="staff-notice-heading">
          <div><span className="staff-eyebrow">LAB INSPECTIONS</span><h2>Inspection schedule</h2></div>
          <span className={`staff-notice-count${overdueInspections.length ? ' overdue' : ''}`}>
            {overdueInspections.length ? `${overdueInspections.length} overdue` : 'On track'}
          </span>
        </div>
        {overdueInspections.length > 0 && (
          <div className="staff-schedule-dashboard-list">
            {overdueInspections.map((schedule) => (
              <button type="button" className="staff-schedule-dashboard-item overdue" key={schedule.id} onClick={() => viewInspection(schedule)}>
                <time>{formatDate(schedule.date, { month: 'short', day: 'numeric' })}</time>
                <span><strong>{schedule.title}</strong><small>{schedule.equipment} · {schedule.location}</small></span>
                <b>Overdue</b>
              </button>
            ))}
          </div>
        )}
        {upcomingInspections.length > 0 ? (
          <div className="staff-schedule-dashboard-list">
            {upcomingInspections.map((schedule) => (
              <button type="button" className="staff-schedule-dashboard-item" key={schedule.id} onClick={() => viewInspection(schedule)}>
                <time>{formatDate(schedule.date, { month: 'short', day: 'numeric' })}</time>
                <span><strong>{schedule.title}</strong><small>{schedule.start} · {schedule.equipment} · {schedule.location}</small></span>
                <b>{schedule.status}</b>
              </button>
            ))}
          </div>
        ) : (
          <div className="staff-notice-empty staff-schedule-dashboard-empty">
            <span className="staff-empty-icon"><StaffIcon name="calendar" /></span>
            <strong>No upcoming inspections</strong>
            <p>Keep lab equipment on track by planning the next inspection.</p>
            <button type="button" className="staff-schedule-dashboard-cta" onClick={scheduleInspection}>
              + Schedule Inspection
            </button>
          </div>
        )}
      </section>

      <section className="staff-dashboard-health" aria-labelledby="staff-dashboard-health-title">
        <div className="staff-dashboard-widget-heading">
          <div><span className="staff-eyebrow">LIVE INVENTORY</span><h2 id="staff-dashboard-health-title">Equipment health</h2></div>
          <span>{inventoryLocationCount} labs / locations</span>
        </div>
        <div className="staff-health-bar" role="img" aria-label={healthBreakdown.map(({ label, count }) => `${count} ${label}`).join(', ')}>
          {healthBreakdown.map(({ label, count, color }) => (
            <span key={label} style={{ width: `${assets.length ? (count / assets.length) * 100 : 0}%`, backgroundColor: color }} />
          ))}
        </div>
        <div className="staff-health-breakdown">
          {healthBreakdown.map(({ label, filter, count, color }) => (
            <button type="button" key={label} onClick={() => openInventoryHealth(filter)}>
              <i style={{ backgroundColor: color }} />
              <span>{label}</span>
              <strong>{count}</strong>
            </button>
          ))}
        </div>
      </section>

      <section className="staff-dashboard-activity" aria-labelledby="staff-dashboard-activity-title">
        <div className="staff-dashboard-widget-heading">
          <div><span className="staff-eyebrow">LATEST CHANGES</span><h2 id="staff-dashboard-activity-title">Recent activity</h2></div>
          <span>{activityItems.length} recent</span>
        </div>
        {activityItems.length ? (
          <div className="staff-activity-timeline">
            {activityItems.map((activity) => (
              <button type="button" className={`staff-activity-item ${activity.icon}`} key={activity.id} onClick={() => openActivity(activity)}>
                <span className="staff-activity-icon"><StaffIcon name={activity.icon} /></span>
                <span className="staff-activity-copy">
                  <strong>{activity.title}</strong>
                  <small>{activity.description}</small>
                  <time dateTime={new Date(activity.timestamp).toISOString()}>
                    {new Date(activity.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                  </time>
                </span>
                <b aria-hidden="true">›</b>
              </button>
            ))}
          </div>
        ) : (
          <div className="staff-dashboard-activity-empty">
            <span className="staff-empty-icon"><StaffIcon name="bell" /></span>
            <strong>No recent activity yet</strong>
            <p>Asset changes, assigned tasks, and inspection alerts will show here.</p>
          </div>
        )}
      </section>

      <section className="staff-notice-section">
        <div className="staff-notice-heading">
          <div><span className="staff-eyebrow">FOLLOW-UP</span><h2>Needs action</h2></div>
          <span className="staff-notice-count">{needsAction.length}</span>
        </div>
        {needsAction.length ? (
          <div className="staff-report-list">
            {needsAction.map((ticket) => (
              <StaffReportCard
                key={ticket.id}
                ticket={ticket}
                onView={viewReport}
                needsAction
              />
            ))}
          </div>
        ) : (
          <div className="staff-notice-empty">
            <span className="staff-empty-icon"><StaffIcon name="bell" /></span>
            <strong>No reports need action</strong>
            <p>Items requiring follow-up will appear here.</p>
          </div>
        )}
      </section>

      <section className="staff-notice-section staff-recent-section">
        <div className="staff-notice-heading">
          <div><span className="staff-eyebrow">SAMPLE MAINTENANCE</span><h2>Recent reports</h2></div>
          <span className="staff-notice-total">{recentReports.length} reports</span>
        </div>
        {recentReports.length ? (
          <div className="staff-report-list">
            {recentReports.map((ticket) => (
              <StaffReportCard
                key={ticket.id}
                ticket={ticket}
                onView={viewReport}
              />
            ))}
          </div>
        ) : (
          <div className="staff-notice-empty">
            <span className="staff-empty-icon"><StaffIcon name="inventory" /></span>
            <strong>No other reports yet</strong>
            <p>Reports needing follow-up are shown above.</p>
          </div>
        )}
      </section>
    </StaffLayout>
  )
}

export default Dashboard
