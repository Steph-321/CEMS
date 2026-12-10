import { useState } from 'react'
import { ProfileAvatar, ProfilePhotoPicker } from '../shared/Photo.jsx'
import seal from '../../assets/campus-seal.png'
import { getCurrentUser, clearCurrentUser, updateMyProfile } from '../auth/localAuth.js'
import ChangePasswordForm from '../shared/ChangePasswordForm.jsx'
import LogoutConfirm from '../shared/LogoutConfirm.jsx'
import NotificationBell from '../shared/NotificationBell.jsx'

/** The signed-in user's own account, from the session saved at sign-in (refreshed from /api/auth/me by App). */
function readProfile() {
  const user = getCurrentUser()
  return {
    profile: { name: user?.name || '', username: user?.username || '', email: user?.email || '', role: user?.role || '', status: user?.status || '' },
    error: '',
  }
}

const navigation = [
  ['dashboard', 'Dashboard', 'dashboard', '/superadmin/dashboard'],
  ['equipment', 'Equipment Inventory', 'inventory', '/superadmin/equipment'],
  ['maintenance', 'Maintenance', 'maintenance', '/superadmin/maintenance'],
  ['schedule', 'Equipment Calendar', 'calendar', '/superadmin/schedule'],
  ['reports', 'Reports & Analytics', 'reports', '/superadmin/reports'],
  ['departments', 'Departments', 'departments', '/superadmin/departments'],
  ['users', 'User Management', 'users', '/superadmin/users'],
  ['password-resets', 'Password Resets', 'passwordResets', '/superadmin/password-resets'],
  ['activity', 'Activity Log', 'activity', '/superadmin/activity'],
]

// Pages grouped under one menu item, shown as tabs at the top of each page in the group.
const subPages = {
  maintenance: [['maintenance', 'Requests', '/superadmin/maintenance'], ['inspections', 'Inspections', '/superadmin/inspections']],
  reports: [['reports', 'Reports & Analytics', '/superadmin/reports'], ['retirement', 'Retirement', '/superadmin/retirement']],
  equipment: [['equipment', 'Equipment Inventory', '/superadmin/equipment'], ['categories', 'Equipment Categories', '/superadmin/categories']],
  // Settings holds campus-wide rules (repair threshold, overdue days, quarterly inspections) only the SuperAdmin owns.
  departments: [['departments', 'Departments', '/superadmin/departments'], ['settings', 'Settings', '/superadmin/settings']],
}
const menuItemFor = (page) => Object.keys(subPages).find((group) => subPages[group].some(([id]) => id === page)) || page

const iconPaths = {
  dashboard: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  inventory: <><path d="M4 7h16v13H4z" /><path d="M8 7V4h8v3M4 11h16" /></>,
  maintenance: <><path d="M14.5 6.5a5 5 0 0 0-6.8 6.8L3 18l3 3 4.7-4.7a5 5 0 0 0 6.8-6.8L14 12l-3-3z" /><path d="m15 4 5 5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18M7 14h3M14 14h3M7 17h3" /></>,
  reports: <><path d="M4 20V4M4 20h17" /><path d="m7 15 4-4 3 2 5-7" /></>,
  users: <><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1zM16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></>,
  retirement: <><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" /></>,
  inspections: <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="m9 14 2 2 4-4" /></>,
  activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
  categories: <><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  departments: <><rect x="2" y="6" width="20" height="13" rx="2" /><path d="M8 6V4a2 2 0 0 1 4 0v2M12 11v4M10 13h4" /></>,
  passwordResets: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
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
  const { profile, error: profileError } = profileState
  const [profileSaved, setProfileSaved] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const initials = profile.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const logout = () => {
    clearCurrentUser()
    navigate('/superadmin')
  }

  const saveProfile = async (event) => {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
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
      const savedUser = await updateMyProfile({ ...updatedProfile, currentPassword: String(form.get('currentPassword') || '') })
      formElement.elements.currentPassword.value = ''
      const savedProfile = { ...updatedProfile, name: savedUser.name, email: savedUser.email }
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
            <button key={id} className={menuItemFor(active) === id ? 'active' : ''} aria-label={label} title={label} onClick={() => navigate(path)}>
              <span className="nav-icon"><SidebarIcon name={icon} /></span>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
          <button className="admin-logout" aria-label="Logout" title="Logout" onClick={() => setConfirmLogout(true)}><span className="nav-icon"><SidebarIcon name="logout" /></span><span>Logout</span></button>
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
            <NotificationBell navigate={navigate} basePath="/superadmin" />
            <div className="admin-profile">
              <button className="admin-profile-trigger" onClick={() => { setProfileOpen((open) => !open); setProfileSaved(false) }} aria-label={`Open ${profile.name} profile`} aria-expanded={profileOpen}>
                <ProfileAvatar className="admin-profile-avatar" initials={initials} />
                <span className="admin-profile-copy"><strong>{profile.name}</strong><small>{profile.role === 'Staff' ? 'Technician' : profile.role}</small></span>
              </button>
            </div>
          </div>
        </header>

        <div className="admin-content">
          {profileOpen ? (
            <section className="profile-view">
              <div className="profile-layout">
                <section className="admin-panel profile-summary">
                  <ProfileAvatar className="profile-large-avatar" initials={initials} />
                  <ProfilePhotoPicker iconOnly />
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
                      <label className="form-span-2">Current Password (needed only to change your email)<input name="currentPassword" type="password" autoComplete="current-password" /></label>
                      <label>Role<input value={profile.role} readOnly /></label>
                      <label>Account Status<input value={profile.status} readOnly /></label>
                    </div>
                    <div className="form-actions"><button type="button" className="secondary-action" onClick={() => { setProfileOpen(false); setProfileSaved(false) }}>Cancel</button><button type="submit" className="primary-action">Save Changes</button></div>
                  </form>
                  <ChangePasswordForm />
                </section>
              </div>
            </section>
          ) : <div className="superadmin-page-transition">
            {/* Section tabs on the left, the page's main buttons on the right of the same row. */}
            {(subPages[menuItemFor(active)] || actions) && (
              <div className="page-section-bar">
                {subPages[menuItemFor(active)] && (
                  <nav className="status-tabs page-section-tabs" aria-label={`${title} sections`}>
                    {subPages[menuItemFor(active)].map(([id, label, path]) => (
                      <button key={id} type="button" className={active === id ? 'active' : ''} aria-current={active === id ? 'page' : undefined} onClick={() => navigate(path)}>{label}</button>
                    ))}
                  </nav>
                )}
                {actions && <div className="page-actions">{actions}</div>}
              </div>
            )}
            {children}
          </div>}
        </div>
      </main>
      {confirmLogout && <LogoutConfirm onCancel={() => setConfirmLogout(false)} onConfirm={logout} />}
    </div>
  )
}

export default SuperAdminLayout
