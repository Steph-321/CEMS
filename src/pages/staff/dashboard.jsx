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
  const inspectionsToday = inspectionSchedules.filter((schedule) =>
    schedule.date === todayKey && schedule.status !== 'Completed')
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
  const availableEquipment = assets.filter((asset) => asset.status === 'Available').length
  const waitingForAssignment = tickets.filter((ticket) => ticket.status === 'Unassigned').length
  const recentReports = tickets
    .filter((ticket) => !ticket.actionable)
    .sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt))
    .slice(0, 5)
  const nextAction = needsAction[0]
    ? {
      type: 'repair',
      eyebrow: 'Assigned repair',
      title: needsAction[0].issue || 'Review assigned repair',
      detail: `${needsAction[0].id} · ${needsAction[0].asset}`,
      actionLabel: 'Open repair',
      onOpen: () => viewReport(needsAction[0].id),
    }
    : overdueInspections[0]
      ? {
        type: 'inspection',
        eyebrow: 'Overdue inspection',
        title: overdueInspections[0].title,
        detail: `${overdueInspections[0].equipment} · ${overdueInspections[0].location}`,
        actionLabel: 'Open inspection',
        onOpen: () => viewInspection(overdueInspections[0]),
      }
      : upcomingInspections[0]
        ? {
          type: 'inspection',
          eyebrow: 'Next inspection',
          title: upcomingInspections[0].title,
          detail: `${formatDate(upcomingInspections[0].date, { month: 'short', day: 'numeric' })} · ${upcomingInspections[0].start}`,
          actionLabel: 'View schedule',
          onOpen: () => viewInspection(upcomingInspections[0]),
        }
        : null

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
          <button type="button" className={inspectionsToday.length ? 'attention' : ''} onClick={() => navigate('/staff/calendar')}>
            <strong>{inspectionsToday.length}</strong><span>{inspectionsToday.length === 1 ? 'inspection' : 'inspections'} today</span>
          </button>
          <button type="button" className={waitingForAssignment ? 'attention' : ''} onClick={() => navigate('/staff/notifications')}>
            <strong>{waitingForAssignment}</strong><span>{waitingForAssignment === 1 ? 'repair waiting' : 'repairs waiting'} for assignment</span>
          </button>
          <button type="button" className={availableEquipment ? '' : 'attention'} onClick={() => openInventoryHealth('Available')}>
            <strong>{availableEquipment}</strong><span>{availableEquipment === 1 ? 'item available' : 'items available'}</span>
          </button>
        </div>
        <button type="button" className="staff-welcome-scan" onClick={() => navigate('/staff/scan')}>
          <StaffIcon name="scan" /> Scan equipment
        </button>
      </section>

      <section className={`staff-dashboard-next-action${nextAction ? ` ${nextAction.type}` : ' complete'}`} aria-labelledby="staff-dashboard-next-action-title">
        <div className="staff-next-action-icon"><StaffIcon name={nextAction?.type === 'inspection' ? 'calendar' : nextAction ? 'tasks' : 'bell'} /></div>
        <div className="staff-next-action-copy">
          <p className="staff-next-action-eyebrow">{nextAction?.eyebrow || 'Next action'}</p>
          <h2 id="staff-dashboard-next-action-title">{nextAction?.title || 'You’re all caught up'}</h2>
          <p>{nextAction?.detail || 'There are no urgent repairs or overdue inspections right now.'}</p>
        </div>
        {nextAction ? (
          <button type="button" className="staff-next-action-button" onClick={nextAction.onOpen}>{nextAction.actionLabel} <span aria-hidden="true">›</span></button>
        ) : (
          <button type="button" className="staff-next-action-button" onClick={() => navigate('/staff/inventory')}>View inventory <span aria-hidden="true">›</span></button>
        )}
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
