import { useEffect, useMemo, useState } from 'react'
import seal from '../../assets/campus-seal.png'
import StaffLayout, { StaffIcon } from './StaffLayout.jsx'
import StaffReportCard from './StaffReportCard.jsx'
import { useStaffData } from './useStaffData.js'
import { getCurrentUser } from '../auth/localAuth.js'
import { dateKey, formatDate, isInspectionSchedule } from './scheduler/scheduleDateUtils.js'
import {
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
  const needsAction = tickets.filter((ticket) => ticket.actionable)
  const notUsable = assets.filter((asset) => asset.status === 'Out of Service').length
  const equipmentToWatch = assets.filter((asset) => ['Out of Service', 'Under Maintenance', 'Needs Inspection'].includes(asset.status)).length
  const recentReports = tickets
    .filter((ticket) => !ticket.actionable)
    .sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt))
    .slice(0, 5)

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const viewReport = (ticketId) => navigate(`/staff/notifications/${ticketId}`)

  useEffect(() => {
    const syncSchedules = () => {
      setSchedules(readScheduleList()) // re-read so archived schedules stay hidden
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
    navigate('/staff/calendar?create=inspection')
  }

  const openInventoryHealth = (filter) => {
    sessionStorage.setItem(inventoryHealthFilterStorageKey, filter)
    navigate('/staff/inventory')
  }

  const viewInspection = (schedule) => {
    navigate(`/staff/calendar?schedule=${schedule.id}`)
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
      <section className="staff-welcome-card" aria-labelledby="staff-welcome-title">
        <img className="staff-welcome-seal" src={seal} alt="" aria-hidden="true" />
        <p className="staff-welcome-date"><time dateTime={todayDateTime}>{todayLabel}</time></p>
        <h1 id="staff-welcome-title">Good day{firstName ? `, ${firstName}` : ''}</h1>
        <div className="staff-welcome-stats">
          <button type="button" className={needsAction.length ? 'attention' : ''} onClick={() => navigate('/staff/notifications')}>
            <strong>{needsAction.length}</strong><span>{needsAction.length === 1 ? 'repair' : 'repairs'} assigned to you</span>
          </button>
          <button type="button" className={overdueInspections.length ? 'attention' : ''} onClick={() => navigate('/staff/calendar')}>
            <strong>{overdueInspections.length}</strong><span>overdue {overdueInspections.length === 1 ? 'inspection' : 'inspections'}</span>
          </button>
          <button type="button" className={notUsable ? 'attention' : ''} onClick={() => openInventoryHealth('Out of Service')}>
            <strong>{notUsable}</strong><span>{notUsable === 1 ? 'item' : 'items'} not usable</span>
          </button>
        </div>
        <button type="button" className="staff-welcome-scan" onClick={() => navigate('/staff/scan')}>
          <StaffIcon name="scan" /> Scan equipment
        </button>
      </section>

      <section className="staff-notice-section">
        <div className="staff-notice-heading">
          <h2>Assigned to you</h2>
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
            <strong>Nothing assigned to you</strong>
            <p>Repairs your administrator assigns to you appear here first.</p>
          </div>
        )}
      </section>

      <section className="staff-notice-section staff-schedule-dashboard-section">
        <div className="staff-notice-heading">
          <h2>Inspections</h2>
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

      <section className="staff-dashboard-focus" aria-labelledby="staff-dashboard-focus-title">
        <div className="staff-dashboard-widget-heading">
          <div>
            <p className="staff-dashboard-widget-kicker">Your workspace</p>
            <h2 id="staff-dashboard-focus-title">Shift focus</h2>
          </div>
          <span>{needsAction.length + overdueInspections.length ? 'Needs attention' : 'Looking good'}</span>
        </div>
        <div className="staff-focus-grid">
          <button type="button" className={`staff-focus-card${needsAction.length ? ' priority' : ''}`} onClick={() => navigate('/staff/notifications')}>
            <span className="staff-focus-icon"><StaffIcon name="tasks" /></span>
            <span className="staff-focus-copy"><strong>{needsAction.length}</strong><small>assigned {needsAction.length === 1 ? 'repair' : 'repairs'}</small></span>
            <b aria-hidden="true">›</b>
          </button>
          <button type="button" className={`staff-focus-card${overdueInspections.length ? ' priority' : ''}`} onClick={() => navigate('/staff/calendar')}>
            <span className="staff-focus-icon calendar"><StaffIcon name="calendar" /></span>
            <span className="staff-focus-copy"><strong>{upcomingInspections.length}</strong><small>upcoming {upcomingInspections.length === 1 ? 'inspection' : 'inspections'}</small></span>
            <b aria-hidden="true">›</b>
          </button>
          <button type="button" className={`staff-focus-card${equipmentToWatch ? ' watch' : ''}`} onClick={() => navigate('/staff/inventory')}>
            <span className="staff-focus-icon inventory"><StaffIcon name="computer" /></span>
            <span className="staff-focus-copy"><strong>{equipmentToWatch}</strong><small>items to watch</small></span>
            <b aria-hidden="true">›</b>
          </button>
        </div>
        <div className="staff-focus-note">
          <span className="staff-focus-note-mark"><StaffIcon name={needsAction.length || overdueInspections.length ? 'bell' : 'tasks'} /></span>
          <p>{needsAction.length || overdueInspections.length
            ? 'Start with the items marked for attention to keep today on track.'
            : 'No urgent items right now. You are ready for a smooth shift.'}</p>
        </div>
      </section>

      <section className="staff-dashboard-health" aria-labelledby="staff-dashboard-health-title">
        <div className="staff-dashboard-widget-heading">
          <h2 id="staff-dashboard-health-title">Equipment health</h2>
          <span>{assets.length} {assets.length === 1 ? 'item' : 'items'} · {inventoryLocationCount} {inventoryLocationCount === 1 ? 'location' : 'locations'}</span>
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
          <h2 id="staff-dashboard-activity-title">Recent activity</h2>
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
            <p>Equipment changes, assigned tasks, and inspection alerts will show here.</p>
          </div>
        )}
      </section>


      <section className="staff-notice-section staff-recent-section">
        <div className="staff-notice-heading">
          <h2>Recent requests</h2>
          <button type="button" className="staff-notice-link" onClick={() => navigate('/staff/notifications')}>All tasks</button>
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
            <strong>No other requests yet</strong>
            <p>Problems you report appear here.</p>
          </div>
        )}
      </section>
    </StaffLayout>
  )
}

export default Dashboard
