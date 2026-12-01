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
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}

function StaffLayout({ setPath, activePath, children, onContentScroll, floatingAction }) {
  const { role } = useSchedulerRole()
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
            <img src={seal} alt="CTU emblem" />
            <span>Campus Equipment<strong>Management System</strong></span>
          </div>
          <div className="staff-header-actions">
            <span className="staff-portal-label">STAFF PORTAL</span>
            <button
              type="button"
              className={`staff-notification-button${notificationCenterOpen ? ' active' : ''}`}
              aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              aria-expanded={notificationCenterOpen}
              onClick={() => setNotificationCenterOpen((open) => !open)}
            >
              <StaffIcon name="bell" />
              {unreadCount > 0 && <span className="staff-notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
          </div>
        </header>

        <main
          className="staff-notifications"
          onScroll={onContentScroll}
        >
          {children}
        </main>

        {floatingAction}

        {notificationCenterOpen && (
          <div className="staff-notification-drawer-scrim" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNotificationCenterOpen(false)
          }}>
            <section className="staff-notification-drawer" role="dialog" aria-modal="true" aria-labelledby="staff-notification-drawer-title">
              <header className="staff-notification-drawer-header">
                <div><span className="staff-eyebrow">SCHEDULE UPDATES</span><h2 id="staff-notification-drawer-title">Notification Center</h2></div>
                <button type="button" aria-label="Close notifications" onClick={() => setNotificationCenterOpen(false)}>×</button>
              </header>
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
                    <strong>No {notificationFilter === 'All' ? '' : notificationFilter.toLowerCase()} notifications</strong>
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
          <span className="staff-nav-section-label">WORKSPACE</span>
          <button type="button" className={activePath === 'dashboard' ? 'active' : ''} aria-label="Home" title="Home" aria-current={activePath === 'dashboard' ? 'page' : undefined} onClick={() => navigate('/staff/dashboard')}><span><StaffIcon name="home" /></span><small>Home</small></button>
          <button type="button" className={activePath === 'inventory' ? 'active' : ''} aria-label="Inventory" title="Inventory" aria-current={activePath === 'inventory' ? 'page' : undefined} onClick={() => navigate('/staff/inventory')}><span><StaffIcon name="inventory" /></span><small>Inventory</small></button>
          <button type="button" className={`staff-nav-add ${activePath === 'scan' ? 'active' : ''}`} aria-label="Scan equipment" title="Scan equipment" aria-current={activePath === 'scan' ? 'page' : undefined} onClick={() => navigate('/staff/scan')}><span><StaffIcon name="scan" /></span><small>Scan</small></button>
          <button type="button" className={activePath === 'calendar' ? 'active' : ''} aria-label="Calendar" title="Calendar" aria-current={activePath === 'calendar' ? 'page' : undefined} onClick={() => navigate('/staff/calendar')}><span><StaffIcon name="calendar" /></span><small>Calendar</small></button>
          <button type="button" className={activePath === 'profile' ? 'active' : ''} aria-label="Profile" title="Profile" aria-current={activePath === 'profile' ? 'page' : undefined} onClick={() => navigate('/staff/profile')}><span><StaffIcon name="profile" /></span><small>Profile</small></button>
        </nav>
      </div>
    </div>
  )
}

export default StaffLayout
