import { useEffect, useMemo, useState } from 'react'
import seal from '../../assets/campus-seal.png'
import { getAccountProfileStorageKey, getCurrentUser, clearCurrentUser, updateMyProfile } from '../auth/localAuth.js'
import { focusScheduleStorageKey } from '../staff/scheduler/scheduleNotifications.js'
import { useScheduleNotificationFeed } from '../staff/scheduler/useScheduleNotificationFeed.js'
import { initialNotifications } from './adminData.jsx'

const profileStorageKey = 'cems-superadmin-profile'
const defaultProfile = {
  name: 'SuperAdmin',
  username: '@superadmin',
  email: 'superadmin@cems.edu',
  role: 'SuperAdmin',
  status: 'Active',
}

function readProfile() {
  try {
    const currentUser = getCurrentUser()
    const saved = localStorage.getItem(currentUser ? getAccountProfileStorageKey(currentUser.id) : profileStorageKey)
    if (!saved) {
      if (!currentUser) return { profile: defaultProfile, error: '' }
      return {
        profile: Object.fromEntries(Object.keys(defaultProfile).map((field) => [field, currentUser[field]])),
        error: '',
      }
    }

    const parsed = JSON.parse(saved)
    const fields = Object.keys(defaultProfile)
    if (!parsed || typeof parsed !== 'object' || fields.some((field) => typeof parsed[field] !== 'string')) {
      throw new Error('Saved SuperAdmin profile has an invalid format.')
    }

    return { profile: Object.fromEntries(fields.map((field) => [field, parsed[field]])), error: '' }
  } catch (error) {
    console.error('Unable to load SuperAdmin profile.', error)
    return { profile: defaultProfile, error: 'Could not load the saved profile. Your edits may not be retained.' }
  }
}

const navigation = [
  ['dashboard', 'Dashboard', 'dashboard', '/superadmin/dashboard'],
  ['equipment', 'Asset Inventory', 'inventory', '/superadmin/equipment'],
  ['maintenance', 'Maintenance', 'maintenance', '/superadmin/maintenance'],
  ['schedule', 'Equipment Calendar', 'calendar', '/superadmin/schedule'],
  ['reports', 'Reports & Analytics', 'reports', '/superadmin/reports'],
  ['users', 'User Management', 'users', '/superadmin/users'],
  ['departments', 'Departments', 'departments', '/superadmin/departments'],
]

const iconPaths = {
  dashboard: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  inventory: <><path d="M4 7h16v13H4z" /><path d="M8 7V4h8v3M4 11h16" /></>,
  maintenance: <><path d="M14.5 6.5a5 5 0 0 0-6.8 6.8L3 18l3 3 4.7-4.7a5 5 0 0 0 6.8-6.8L14 12l-3-3z" /><path d="m15 4 5 5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18M7 14h3M14 14h3M7 17h3" /></>,
  reports: <><path d="M4 20V4M4 20h17" /><path d="m7 15 4-4 3 2 5-7" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1zM16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>,
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  departments: <><rect x="2" y="6" width="20" height="13" rx="2" /><path d="M8 6V4a2 2 0 0 1 4 0v2M12 11v4M10 13h4" /></>,
}

function SidebarIcon({ name }) {
  return <svg className="admin-nav-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name]}</svg>
}

/**
 * Page shell. The header is the only place a page's title appears.
 * - subtitle: one short line under the title
 * - actions: the page's main buttons, shown once at the top right of the content
 * - onBack: shows a Back button for sub-pages (detail, edit, add)
 */
function SuperAdminLayout({ setPath, active, title, subtitle, actions, onBack, children }) {
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileState, setProfileState] = useState(readProfile)
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false)
  const [notificationFilter, setNotificationFilter] = useState('All')
  const [systemNotifications, setSystemNotifications] = useState(initialNotifications)
  const {
    notifications: scheduleNotifications,
    markRead: markScheduleRead,
    markAllRead: markAllScheduleRead,
  } = useScheduleNotificationFeed('superadmin')
  const { profile, error: profileError } = profileState
  const [profileSaved, setProfileSaved] = useState(false)
  const notifications = useMemo(() => [
    ...scheduleNotifications,
    ...systemNotifications,
  ], [scheduleNotifications, systemNotifications])
  const visibleNotifications = useMemo(() => notifications.filter((notification) => {
    if (notificationFilter === 'All') return true
    if (notificationFilter === 'Unread') return !notification.read
    if (['Upcoming', 'Changes', 'Overdue'].includes(notificationFilter)) {
      return notification.kind === 'schedule' && notification.type === notificationFilter.toLowerCase()
    }
    return notification.kind === notificationFilter.toLowerCase()
  }), [notifications, notificationFilter])
  const unreadCount = notifications.filter((notification) => !notification.read).length
  const initials = profile.name === 'SuperAdmin'
    ? 'SA'
    : profile.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()

  useEffect(() => {
    if (!notificationCenterOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setNotificationCenterOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [notificationCenterOpen])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const openNotification = (notification) => {
    if (notification.kind === 'schedule') {
      markScheduleRead(notification.id)
    } else {
      setSystemNotifications((current) => current.map((item) => (
        item.id === notification.id ? { ...item, read: true } : item
      )))
    }
    setNotificationCenterOpen(false)
    if (!notification.scheduleId) {
      navigate('/superadmin/notifications')
      return
    }
    localStorage.setItem(focusScheduleStorageKey, notification.scheduleId)
    navigate('/superadmin/schedule')
    window.dispatchEvent(new CustomEvent('cems-calendar-focus-schedule', {
      detail: { scheduleId: notification.scheduleId },
    }))
  }

  const markAllNotificationsRead = () => {
    setSystemNotifications((current) => current.map((item) => ({ ...item, read: true })))
    markAllScheduleRead()
  }

  const markNotificationRead = (notification) => {
    if (notification.kind === 'schedule') {
      markScheduleRead(notification.id)
      return
    }
    setSystemNotifications((current) => current.map((item) => (
      item.id === notification.id ? { ...item, read: true } : item
    )))
  }

  const logout = () => {
    clearCurrentUser()
    navigate('/superadmin')
  }

  const saveProfile = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const updatedProfile = {
      ...profile,
      name: String(form.get('name')).trim(),
      username: String(form.get('username')).trim(),
      email: String(form.get('email')).trim(),
    }

    if (!updatedProfile.name || !updatedProfile.username || !updatedProfile.email) {
      setProfileState((current) => ({ ...current, error: 'Name, username, and email are required.' }))
      setProfileSaved(false)
      return
    }

    try {
      // Name and email are saved to the database; the username is changed only from User Management.
      const savedUser = await updateMyProfile(updatedProfile)
      const savedProfile = { ...updatedProfile, name: savedUser.name, email: savedUser.email }
      localStorage.setItem(getAccountProfileStorageKey(savedUser.id), JSON.stringify(savedProfile))
      setProfileState({ profile: savedProfile, error: '' })
      setProfileSaved(true)
    } catch (error) {
      console.error('Unable to save SuperAdmin profile.', error)
      setProfileState((current) => ({ ...current, error: error.message || 'Could not save your profile. Please try again.' }))
      setProfileSaved(false)
    }
  }

  return (
    <div className="admin-shell superadmin-shell">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <img src={seal} alt="Campus seal" />
          <div><strong>CEMS</strong><span>SuperAdmin</span></div>
        </div>

        <nav className="admin-navigation" aria-label="SuperAdmin pages">
          {navigation.map(([id, label, icon, path]) => (
            <button key={id} className={active === id ? 'active' : ''} aria-label={label} title={label} onClick={() => navigate(path)}>
              <span className="nav-icon"><SidebarIcon name={icon} /></span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <button className={`admin-side-link ${active === 'notifications' ? 'active' : ''}`} aria-label="Notifications" title="Notifications" onClick={() => navigate('/superadmin/notifications')}>
            <span className="nav-icon"><SidebarIcon name="bell" /></span><span>Notifications</span>
          </button>
          <button className="admin-logout" aria-label="Logout" title="Logout" onClick={logout}><span className="nav-icon"><SidebarIcon name="logout" /></span><span>Logout</span></button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-header">
          <div className="admin-header-title">
            {(profileOpen || onBack) && (
              <button
                type="button"
                className="header-back"
                onClick={profileOpen ? () => { setProfileOpen(false); setProfileSaved(false) } : onBack}
                aria-label={profileOpen ? `Back to ${title}` : 'Back'}
                title="Back"
              >←</button>
            )}
            <div>
              <h1>{profileOpen ? 'My Profile' : title}</h1>
              {(profileOpen || subtitle) && (
                <p className="admin-header-subtitle">{profileOpen ? 'View and update your account information.' : subtitle}</p>
              )}
            </div>
          </div>
          <div className="header-actions">
            <button
              aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
              aria-expanded={notificationCenterOpen}
              className={`header-bell staff-notification-button${notificationCenterOpen ? ' active' : ''}`}
              onClick={() => setNotificationCenterOpen((open) => !open)}
            >
              <SidebarIcon name="bell" />
              {unreadCount > 0 && <span className="staff-notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
            </button>
            <div className="admin-profile">
              <button className="admin-profile-trigger" onClick={() => { setProfileOpen((open) => !open); setProfileSaved(false) }} aria-label={`Open ${profile.name} profile`} aria-expanded={profileOpen}>
                <span className="admin-profile-avatar">{initials}</span>
                <span className="admin-profile-copy"><strong>{profile.name}</strong><small>{profile.role}</small></span>
              </button>
            </div>
          </div>
        </header>

        <div className="admin-content">
          {profileOpen ? (
            <section className="profile-view">
              <div className="profile-layout">
                <section className="admin-panel profile-summary">
                  <div className="profile-large-avatar">{initials}</div>
                  <h2>{profile.name}</h2>
                  <p>{profile.email}</p>
                  <span className="role-pill">{profile.role}</span>
                  <div className="profile-summary-details">
                    <div><span>Account status</span><strong className="status-badge user-active">{profile.status}</strong></div>
                    <div><span>Username</span><strong>{profile.username}</strong></div>
                  </div>
                </section>
                <section className="admin-panel">
                  <div className="panel-heading"><div><h2>Personal Information</h2><p>Keep your administrator contact details up to date.</p></div></div>
                  {profileSaved && <p className="save-message">Profile changes saved.</p>}
                  {profileError && <p className="save-error" role="alert">{profileError}</p>}
                  <form className="admin-form" onSubmit={saveProfile}>
                    <div className="admin-form-grid">
                      <label>Full Name *<input name="name" defaultValue={profile.name} required /></label>
                      <label>Username *<input name="username" defaultValue={profile.username} readOnly title="Ask an administrator to change your username" /></label>
                      <label className="form-span-2">Email Address *<input name="email" type="email" defaultValue={profile.email} required /></label>
                      <label>Role<input value={profile.role} readOnly /></label>
                      <label>Account Status<input value={profile.status} readOnly /></label>
                    </div>
                    <div className="form-actions"><button type="button" className="secondary-action" onClick={() => { setProfileOpen(false); setProfileSaved(false) }}>Cancel</button><button type="submit" className="primary-action">Save Changes</button></div>
                  </form>
                </section>
              </div>
            </section>
          ) : <div className="superadmin-page-transition">{actions && <div className="page-actions">{actions}</div>}{children}</div>}
        </div>
      </main>
      {notificationCenterOpen && (
        <div
          className="staff-notification-drawer-scrim"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNotificationCenterOpen(false)
          }}
        >
          <section className="staff-notification-drawer" role="dialog" aria-modal="true" aria-labelledby="superadmin-notification-drawer-title">
            <header className="staff-notification-drawer-header">
              <div><span className="staff-eyebrow">UPDATES &amp; ALERTS</span><h2 id="superadmin-notification-drawer-title">Notification Center</h2></div>
              <button type="button" aria-label="Close notifications" onClick={() => setNotificationCenterOpen(false)}>×</button>
            </header>
            <div className="staff-notification-filter-list" role="group" aria-label="Filter notifications">
              {['All', 'Unread', 'Upcoming', 'Changes', 'Overdue', 'Maintenance', 'Warranty', 'Audit'].map((filter) => (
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
                <article className={`staff-notification-item ${notification.kind === 'schedule' ? notification.type : notification.kind}${notification.read ? ' read' : ''}`} key={notification.id}>
                  <button type="button" className="staff-notification-item-main" onClick={() => openNotification(notification)}>
                    <span className="staff-notification-item-type">{notification.kind === 'schedule' ? notification.type : notification.kind}</span>
                    <strong>{notification.title}</strong>
                    <span>{notification.message}{notification.category ? ` · ${notification.category}` : ''}</span>
                    <time dateTime={notification.createdAt || undefined}>{notification.time || new Date(notification.createdAt).toLocaleString()}</time>
                  </button>
                  {!notification.read && (
                    <button type="button" className="staff-notification-mark-read" onClick={() => markNotificationRead(notification)}>
                      Mark read
                    </button>
                  )}
                </article>
              )) : (
                <div className="staff-notification-empty">
                  <SidebarIcon name="bell" />
                  <strong>No {notificationFilter === 'All' ? '' : notificationFilter.toLowerCase()} notifications</strong>
                  <span>Schedule updates and system alerts will appear here.</span>
                </div>
              )}
            </div>
            <div className="staff-notification-drawer-actions">
              <button type="button" onClick={() => { setNotificationCenterOpen(false); navigate('/superadmin/notifications') }}>
                View all notifications →
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default SuperAdminLayout
