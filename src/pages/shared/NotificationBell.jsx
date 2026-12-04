import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { focusScheduleStorageKey } from '../staff/scheduler/scheduleNotifications.js'
import { formatDateTime } from './users/userHelpers.js'

const bellIcon = (
  <svg className="admin-nav-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
  </svg>
)

/**
 * Header bell with an unread badge; opens a side panel of the signed-in user's notifications from the database.
 * Opening one goes to its page: maintenance requests → Maintenance, retirement decisions → Retirement,
 * schedules → the calendar with that schedule open.
 */
function NotificationBell({ navigate, basePath }) {
  const [data, setData] = useState({ unread: 0, items: [] })
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('All')
  const [error, setError] = useState('')

  const load = () => apiFetch('/notifications').then((result) => { setData(result); setError('') })

  useEffect(() => {
    let cancelled = false
    const refresh = () => apiFetch('/notifications').then((result) => { if (!cancelled) setData(result) }).catch(() => {})
    refresh()
    window.addEventListener('cems-notifications-changed', refresh)
    return () => {
      cancelled = true
      window.removeEventListener('cems-notifications-changed', refresh)
    }
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  const toggle = () => {
    if (!open) load().catch((loadError) => setError(loadError.message))
    setOpen(!open)
  }

  const markRead = async (item) => {
    if (!item.isRead) await apiFetch(`/notifications/${item.notificationId}/read`, { method: 'PATCH' })
    await load()
  }

  const openItem = async (item) => {
    try {
      await markRead(item)
      const page = item.requestId ? 'maintenance' : item.scheduleId ? 'schedule' : item.notificationType === 'Audit' ? 'retirement' : null
      if (item.scheduleId) localStorage.setItem(focusScheduleStorageKey, `SCH-${String(item.scheduleId).padStart(3, '0')}`)
      if (page) {
        setOpen(false)
        navigate(`${basePath}/${page}`)
      }
    } catch (openError) {
      setError(openError.message)
    }
  }

  const markAllRead = async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'PATCH' })
      await load()
    } catch (markError) {
      setError(markError.message)
    }
  }

  const shown = data.items.filter((item) => filter === 'All' || !item.isRead)

  return (
    <>
      <button
        aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`}
        aria-expanded={open}
        className={`header-bell staff-notification-button${open ? ' active' : ''}`}
        onClick={toggle}
      >
        {bellIcon}
        {data.unread > 0 && <span className="staff-notification-badge">{data.unread > 99 ? '99+' : data.unread}</span>}
      </button>

      {open && (
        <div className="staff-notification-drawer-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false) }}>
          <section className="staff-notification-drawer" role="dialog" aria-modal="true" aria-labelledby="notification-drawer-title">
            <header className="staff-notification-drawer-header">
              <div><span className="staff-eyebrow">UPDATES &amp; ALERTS</span><h2 id="notification-drawer-title">Notifications</h2></div>
              <button type="button" aria-label="Close notifications" onClick={() => setOpen(false)}>×</button>
            </header>
            <div className="staff-notification-filter-list" role="group" aria-label="Filter notifications">
              {['All', 'Unread'].map((option) => (
                <button type="button" key={option} className={filter === option ? 'active' : ''} aria-pressed={filter === option} onClick={() => setFilter(option)}>{option}</button>
              ))}
            </div>
            <div className="staff-notification-drawer-actions">
              <span>{data.unread} unread</span>
              <button type="button" disabled={!data.unread} onClick={markAllRead}>Mark all read</button>
            </div>
            {error && <p className="save-error" role="alert">{error}</p>}
            <div className="staff-notification-list">
              {shown.length ? shown.map((item) => (
                <article className={`staff-notification-item${item.isRead ? ' read' : ''}`} key={item.notificationId}>
                  <button type="button" className="staff-notification-item-main" onClick={() => openItem(item)}>
                    <span className="staff-notification-item-type">{item.notificationType}{item.requestCode ? ` · ${item.requestCode}` : ''}</span>
                    <strong>{item.title}</strong>
                    <span>{item.message}</span>
                    <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                  </button>
                  {!item.isRead && (
                    <button type="button" className="staff-notification-mark-read" onClick={() => markRead(item).catch((markError) => setError(markError.message))}>Mark read</button>
                  )}
                </article>
              )) : (
                <div className="staff-notification-empty">
                  {bellIcon}
                  <strong>{filter === 'Unread' ? 'No unread notifications' : 'No notifications yet'}</strong>
                  <span>Maintenance and retirement updates will appear here.</span>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}

export default NotificationBell
