import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { focusScheduleStorageKey } from '../staff/scheduler/scheduleNotifications.js'
import { formatDateTime } from './users/userHelpers.js'

/** The signed-in user's notifications from the database. Opening one marks it read. */
function Notifications({ Layout, setPath, basePath }) {
  const [data, setData] = useState({ unread: 0, items: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('All')

  const load = () => apiFetch('/notifications').then(setData)

  useEffect(() => {
    let cancelled = false
    apiFetch('/notifications')
      .then((result) => { if (!cancelled) setData(result) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const open = async (item) => {
    try {
      if (!item.isRead) await apiFetch(`/notifications/${item.notificationId}/read`, { method: 'PATCH' })
      window.dispatchEvent(new Event('cems-notifications-changed'))
      if (item.requestId || item.scheduleId) {
        const page = item.requestId ? 'maintenance' : 'schedule'
        if (item.scheduleId) localStorage.setItem(focusScheduleStorageKey, `SCH-${String(item.scheduleId).padStart(3, '0')}`)
        window.history.pushState({}, '', `${basePath}/${page}`)
        setPath(`${basePath}/${page}`)
      } else {
        await load()
      }
    } catch (openError) {
      setError(openError.message)
    }
  }

  const markAllRead = async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'PATCH' })
      await load()
      window.dispatchEvent(new Event('cems-notifications-changed'))
    } catch (markError) {
      setError(markError.message)
    }
  }

  const shown = data.items.filter((item) => filter === 'All' || (filter === 'Unread' ? !item.isRead : item.isRead))

  return (
    <Layout
      setPath={setPath}
      active="notifications"
      title="Notifications"
      subtitle={data.unread ? `${data.unread} unread` : 'You are all caught up'}
      actions={data.unread > 0 && <button className="secondary-action" onClick={markAllRead}>Mark all as read</button>}
    >
      {error && <p className="save-error" role="alert">{error}</p>}
      <section className="admin-panel">
        <div className="status-tabs" role="tablist" aria-label="Filter notifications">
          {['All', 'Unread', 'Read'].map((option) => (
            <button key={option} role="tab" aria-selected={filter === option} className={filter === option ? 'active' : ''} onClick={() => setFilter(option)}>{option}</button>
          ))}
        </div>
        <ul className="notification-list">
          {shown.map((item) => (
            <li key={item.notificationId}>
              <button className={`notification-item${item.isRead ? '' : ' unread'}`} onClick={() => open(item)}>
                <span className="notification-dot" aria-hidden="true" />
                <span className="notification-body">
                  <strong>{item.title}</strong>
                  <span>{item.message}</span>
                  <small>{item.notificationType}{item.requestCode ? ` · ${item.requestCode}` : ''} · {formatDateTime(item.createdAt)}</small>
                </span>
                {!item.isRead && <span className="visually-hidden">Unread</span>}
              </button>
            </li>
          ))}
        </ul>
        {!shown.length && <div className="empty-state">{loading ? 'Loading…' : 'No notifications here.'}</div>}
      </section>
    </Layout>
  )
}

export default Notifications
