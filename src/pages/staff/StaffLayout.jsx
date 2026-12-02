import { useEffect, useMemo, useState } from 'react'
import seal from '../../assets/campus-seal.png'
import {
  evaluateScheduleAlerts,
  focusScheduleStorageKey,
  isNotificationForUser,
  persistScheduleList,
  persistScheduleNotifications,
  readScheduleList,
  readScheduleNotifications,
  scheduleListEvent,
  scheduleNotificationsEvent,
  scheduleNotificationsStorageKey,
  scheduleStorageKey,
} from './scheduler/scheduleNotifications.js'
import { getScheduleActor, useSchedulerRole } from './scheduler/schedulePermissions.js'
import { useStaffData } from './useStaffData.js'
import { getCurrentUser } from '../auth/localAuth.js'

export function StaffIcon({ name }) {
  const icons = {
    home: <><path d="M3 11l9-8 9 8" /><path d="M5 10v10h5v-6h4v6h5V10" /></>,
    inventory: <><path d="M4 7h16v13H4z" /><path d="M8 7V4h8v3M4 11h16" /></>,
    computer: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M8 21h8M12 17v4M7 8h7v5H7zM17 8h1M17 11h1" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18M7 14h3M14 14h3M7 17h3" /></>,
    profile: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    scan: <><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4z" /><path d="M6.5 6.5h2v2h-2zM15.5 6.5h2v2h-2zM6.5 15.5h2v2h-2zM14 14h2v2h-2zM18 14v2M14 18h2M18 18h2v2h-2z" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m16 16 4.5 4.5" /></>,
    filter: <><path d="M4 6h16M7 12h10M10 18h4" /><circle cx="8" cy="6" r="1.5" /><circle cx="15" cy="12" r="1.5" /><circle cx="12" cy="18" r="1.5" /></>,
    tasks: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M8.5 11l2 2 4-4M8.5 17h7" /></>,
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}

function StaffLayout({ setPath, activePath, children }) {
  const { role } = useSchedulerRole()
  const { tasks, online, error: dataError, refresh } = useStaffData()
  const assignedToMe = tasks.filter((task) => task.actionable)
  const me = getCurrentUser()
  const initials = (me?.name || 'S').split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  const [notifications, setNotifications] = useState(readScheduleNotifications)
  const [notificationFilter, setNotificationFilter] = useState('All')
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false)
  const [toastNotification, setToastNotification] = useState(null)
  const actor = getScheduleActor(role)

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const visibleNotifications = useMemo(() => notifications
    .filter((notification) => isNotificationForUser(notification, role, actor))
    .filter((notification) => notificationFilter === 'All' || notification.type === notificationFilter.toLowerCase())
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt)), [notifications, notificationFilter, role, actor])
  const unreadCount = visibleNotifications.filter((notification) => !notification.read).length
  const bellCount = unreadCount + assignedToMe.length

  // Fresh equipment and requests each time a staff screen opens (also covers the first screen after sign-in).
  useEffect(() => { window.dispatchEvent(new Event('cems-staff-data-change')) }, [])

  useEffect(() => {
    let evaluating = false
    const seenIds = new Set(readScheduleNotifications().map((notification) => notification.id))

    const refreshNotifications = () => {
      const nextNotifications = readScheduleNotifications()
      const added = nextNotifications.filter((notification) => !seenIds.has(notification.id))
      nextNotifications.forEach((notification) => seenIds.add(notification.id))
      setNotifications(nextNotifications)
      const activeRole = role
      const activeActor = getScheduleActor(activeRole)
      const toastNotice = added.find((notification) => isNotificationForUser(notification, activeRole, activeActor))
      if (toastNotice) setToastNotification(toastNotice)
    }

    const evaluate = () => {
      if (evaluating) return
      evaluating = true
      try {
        const result = evaluateScheduleAlerts(readScheduleList(), readScheduleNotifications())
        if (result.schedulesChanged) persistScheduleList(result.schedules, false)
        if (result.createdNotifications.length) {
          persistScheduleNotifications(result.notifications, false)
        }
        if (result.schedulesChanged) {
          window.dispatchEvent(new CustomEvent(scheduleListEvent, { detail: { schedules: result.schedules } }))
        }
        if (result.createdNotifications.length) {
          window.dispatchEvent(new CustomEvent(scheduleNotificationsEvent, { detail: { notifications: result.notifications } }))
        }
      } finally {
        evaluating = false
      }
    }

    const onScheduleUpdate = () => evaluate()
    const onNotificationsUpdate = () => refreshNotifications()
    const onStorage = (event) => {
      if (event.key === scheduleStorageKey) evaluate()
      if (event.key === scheduleNotificationsStorageKey) refreshNotifications()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') evaluate()
    }

    evaluate()
    const interval = window.setInterval(evaluate, 60_000)
    window.addEventListener(scheduleListEvent, onScheduleUpdate)
    window.addEventListener(scheduleNotificationsEvent, onNotificationsUpdate)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener(scheduleListEvent, onScheduleUpdate)
      window.removeEventListener(scheduleNotificationsEvent, onNotificationsUpdate)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [role])

  useEffect(() => {
    if (!toastNotification) return undefined
    const timeout = window.setTimeout(() => setToastNotification(null), 5000)
    return () => window.clearTimeout(timeout)
  }, [toastNotification])

  useEffect(() => {
    if (!notificationCenterOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setNotificationCenterOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notificationCenterOpen])

  const markNotificationRead = (notificationId) => {
    const updated = notifications.map((notification) => (
      notification.id === notificationId ? { ...notification, read: true } : notification
    ))
    persistScheduleNotifications(updated)
  }

  const markAllNotificationsRead = () => {
    persistScheduleNotifications(notifications.map((notification) => ({ ...notification, read: true })))
  }

  const openNotification = (notification) => {
    markNotificationRead(notification.id)
    setNotificationCenterOpen(false)
    if (notification.scheduleId) {
      localStorage.setItem(focusScheduleStorageKey, notification.scheduleId)
      navigate('/staff/calendar')
      window.dispatchEvent(new CustomEvent('cems-calendar-focus-schedule', {
        detail: { scheduleId: notification.scheduleId },
      }))
    }
  }

  return (
    <div className="staff-dashboard-stage">
      <div className="staff-dashboard">
        <header className="staff-dashboard-header">
          <div className="staff-brand staff-header-brand">
            <img src={seal} alt="Campus seal" />
            <strong>CEMS</strong>
          </div>
          <div className="staff-header-actions">
            <button
              type="button"
              className={`staff-notification-button${notificationCenterOpen ? ' active' : ''}`}
              aria-label={`Notifications${bellCount ? `, ${bellCount} new` : ''}`}
              aria-expanded={notificationCenterOpen}
              onClick={() => setNotificationCenterOpen((open) => !open)}
            >
              <StaffIcon name="bell" />
              {bellCount > 0 && <span className="staff-notification-badge">{bellCount > 99 ? '99+' : bellCount}</span>}
            </button>
            <button type="button" className={`staff-header-avatar${activePath === 'profile' ? ' active' : ''}`} aria-label="My profile" aria-current={activePath === 'profile' ? 'page' : undefined} onClick={() => navigate('/staff/profile')}>{initials}</button>
          </div>
        </header>

        <main className="staff-notifications">
          {!online ? (
            <p className="staff-connection-banner" role="status">You are offline. You can look things up, but reports send only when you have signal.</p>
          ) : dataError ? (
            <p className="staff-connection-banner error" role="alert">{dataError} <button type="button" onClick={refresh}>Try again</button></p>
          ) : null}
          {children}
        </main>

        {notificationCenterOpen && (
          <div className="staff-notification-drawer-scrim" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNotificationCenterOpen(false)
          }}>
            <section className="staff-notification-drawer" role="dialog" aria-modal="true" aria-labelledby="staff-notification-drawer-title">
              <header className="staff-notification-drawer-header">
                <h2 id="staff-notification-drawer-title">Notifications</h2>
                <button type="button" aria-label="Close notifications" onClick={() => setNotificationCenterOpen(false)}>×</button>
              </header>
              {assignedToMe.length > 0 && (
                <div className="staff-notification-assigned">
                  <h3>Assigned to you</h3>
                  {assignedToMe.map((task) => (
                    <button type="button" key={task.id} className="staff-notification-item-main" onClick={() => { setNotificationCenterOpen(false); navigate(`/staff/notifications/${task.id}`) }}>
                      <span className="staff-notification-item-type">{task.severity} priority</span>
                      <strong>{task.asset} · {task.issue}</strong>
                      <span>{task.id} · {task.location || task.assetId}</span>
                    </button>
                  ))}
                </div>
              )}
              <h3 className="staff-notification-section-title">Schedule updates</h3>
              <div className="staff-notification-filter-list" role="group" aria-label="Filter notifications">
                {['All', 'Upcoming', 'Changes', 'Overdue'].map((filter) => (
                  <button
                    type="button"
                    key={filter}
                    className={notificationFilter === filter ? 'active' : ''}
                    aria-pressed={notificationFilter === filter}
                    onClick={() => setNotificationFilter(filter)}
                  >
                    {filter}
                  </button>
                ))}
              </div>
              <div className="staff-notification-drawer-actions">
                <span>{unreadCount} unread</span>
                <button type="button" disabled={!unreadCount} onClick={markAllNotificationsRead}>Mark all read</button>
              </div>
              <div className="staff-notification-list">
                {visibleNotifications.length ? visibleNotifications.map((notification) => (
                  <article className={`staff-notification-item ${notification.type}${notification.read ? ' read' : ''}`} key={notification.id}>
                    <button type="button" className="staff-notification-item-main" onClick={() => openNotification(notification)}>
                      <span className="staff-notification-item-type">{notification.type}</span>
                      <strong>{notification.title}</strong>
                      <span>{notification.message}</span>
                      <time dateTime={notification.createdAt}>{new Date(notification.createdAt).toLocaleString()}</time>
                    </button>
                    {!notification.read && (
                      <button type="button" className="staff-notification-mark-read" onClick={() => markNotificationRead(notification.id)}>
                        Mark read
                      </button>
                    )}
                  </article>
                )) : (
                  <div className="staff-notification-empty">
                    <StaffIcon name="bell" />
                    <strong>{notificationFilter === 'All' ? 'No schedule updates' : `No ${notificationFilter.toLowerCase()} schedule updates`}</strong>
                    <span>Schedule reminders and updates will appear here.</span>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {toastNotification && (
          <button type="button" className={`staff-schedule-live-toast ${toastNotification.type}`} onClick={() => openNotification(toastNotification)}>
            <span>{toastNotification.title}</span>
            <strong>{toastNotification.message}</strong>
          </button>
        )}

        <nav className="staff-bottom-nav" aria-label="Staff navigation">
          <div className="staff-brand staff-sidebar-brand" role="img" aria-label="Campus Equipment Management System">
            <img src={seal} alt="" />
            <span>Campus Equipment<strong>Management System</strong></span>
          </div>
          <button type="button" className={activePath === 'dashboard' ? 'active' : ''} aria-current={activePath === 'dashboard' ? 'page' : undefined} onClick={() => navigate('/staff/dashboard')}><span><StaffIcon name="home" /></span><small>Home</small></button>
          <button type="button" className={activePath === 'inventory' ? 'active' : ''} aria-current={activePath === 'inventory' ? 'page' : undefined} onClick={() => navigate('/staff/inventory')}><span><StaffIcon name="inventory" /></span><small>Inventory</small></button>
          <button type="button" className={`staff-nav-add ${activePath === 'scan' ? 'active' : ''}`} aria-current={activePath === 'scan' ? 'page' : undefined} onClick={() => navigate('/staff/scan')}><span><StaffIcon name="scan" /></span><small>Scan</small></button>
          <button type="button" className={activePath === 'notifications' ? 'active' : ''} aria-current={activePath === 'notifications' ? 'page' : undefined} onClick={() => navigate('/staff/notifications')}><span><StaffIcon name="tasks" />{assignedToMe.length > 0 && <b className="staff-nav-count">{assignedToMe.length}</b>}</span><small>Tasks</small></button>
          <button type="button" className={activePath === 'calendar' ? 'active' : ''} aria-current={activePath === 'calendar' ? 'page' : undefined} onClick={() => navigate('/staff/calendar')}><span><StaffIcon name="calendar" /></span><small>Calendar</small></button>
        </nav>
      </div>
    </div>
  )
}

export default StaffLayout
