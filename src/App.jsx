import { lazy, useEffect, useState } from 'react'
import { sessionEvent } from './api/client.js'
import Login from './pages/auth/login.jsx'
const ForgotPassword = lazy(() => import('./pages/auth/forgotPassword.jsx'))
import ForcedPasswordChange from './pages/auth/ForcedPasswordChange.jsx'
const AdminDashboard = lazy(() => import('./pages/admin/dashboard.jsx'))
const ManageEquipment = lazy(() => import('./pages/admin/manageEquipment.jsx'))
const Maintenance = lazy(() => import('./pages/admin/maintenance.jsx'))
const Inspections = lazy(() => import('./pages/admin/inspections.jsx'))
const Schedule = lazy(() => import('./pages/admin/schedule.jsx'))
const Reports = lazy(() => import('./pages/admin/reports.jsx'))
const RetirementAssessment = lazy(() => import('./pages/admin/retirementAssessment.jsx'))
const ActivityLogs = lazy(() => import('./pages/admin/activityLogs.jsx'))
const Notifications = lazy(() => import('./pages/admin/notifications.jsx'))
const ManageUsers = lazy(() => import('./pages/admin/manageUsers.jsx'))
const AddUser = lazy(() => import('./pages/admin/addUser.jsx'))
const SuperAdminDashboard = lazy(() => import('./pages/SuperAdmin/dashboard.jsx'))
const SuperAdminManageEquipment = lazy(() => import('./pages/SuperAdmin/manageEquipment.jsx'))
const SuperAdminEquipmentCategories = lazy(() => import('./pages/SuperAdmin/equipmentCategories.jsx'))
const SuperAdminMaintenance = lazy(() => import('./pages/SuperAdmin/maintenance.jsx'))
const SuperAdminInspections = lazy(() => import('./pages/SuperAdmin/inspections.jsx'))
const SuperAdminSchedule = lazy(() => import('./pages/SuperAdmin/schedule.jsx'))
const SuperAdminReports = lazy(() => import('./pages/SuperAdmin/reports.jsx'))
const SuperAdminRetirementAssessment = lazy(() => import('./pages/SuperAdmin/retirementAssessment.jsx'))
const SuperAdminActivityLogs = lazy(() => import('./pages/SuperAdmin/activityLogs.jsx'))
const SuperAdminNotifications = lazy(() => import('./pages/SuperAdmin/notifications.jsx'))
const SuperAdminManageUsers = lazy(() => import('./pages/SuperAdmin/manageUsers.jsx'))
const SuperAdminAddUser = lazy(() => import('./pages/SuperAdmin/addUser.jsx'))
const SuperAdminSettings = lazy(() => import('./pages/SuperAdmin/settings.jsx'))
const SuperAdminDepartments = lazy(() => import('./pages/SuperAdmin/departments.jsx'))
const SuperAdminPasswordResets = lazy(() => import('./pages/SuperAdmin/passwordResets.jsx'))
const StaffDashboard = lazy(() => import('./pages/staff/dashboard.jsx'))
const StaffNotifications = lazy(() => import('./pages/staff/notifications.jsx'))
const StaffInventory = lazy(() => import('./pages/staff/inventory.jsx'))
const StaffCalendar = lazy(() => import('./pages/staff/calendar.jsx'))
const StaffScan = lazy(() => import('./pages/staff/scan.jsx'))
const StaffProfile = lazy(() => import('./pages/staff/profile.jsx'))
const StaffItemLog = lazy(() => import('./pages/staff/itemLog.jsx'))
const StaffRepair = lazy(() => import('./pages/staff/staffRepair.jsx'))
import { clearCurrentUser, getCurrentUser, restoreSession, saveCurrentUser, touchActivity } from './pages/auth/localAuth.js'
import './App.css'

/** True when a database-backed session exists for the given role (see getCurrentUser). */
function isLoggedInAs(role) {
  try {
    return getCurrentUser()?.role === role
  } catch {
    return false
  }
}

// Each area of the app and the only role allowed into it.
const protectedAreas = [['/admin/', 'Administrator'], ['/superadmin/', 'SuperAdmin'], ['/staff', 'Staff']]

function App() {
  // Pages may navigate to "/admin/maintenance?tab=For%20review"; routing uses the part before "?".
  const [fullPath, setPath] = useState(window.location.pathname + window.location.search)
  const path = fullPath.split('?')[0]
  const [, setSessionVersion] = useState(0)
  // False until the server has said who (if anyone) the session cookie belongs to.
  const [sessionChecked, setSessionChecked] = useState(false)

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname + window.location.search)
    // client.js reports a rejected token (sign out) or a temporary password the server still requires changing.
    const onSession = (event) => {
      if (event.detail === 'signed-out') {
        clearCurrentUser()
        const publicPath = window.location.pathname === '/forgot-password' ? '/forgot-password' : '/login'
        window.history.pushState({}, '', publicPath)
        setPath(publicPath)
      } else if (event.detail === 'must-change-password') {
        const user = getCurrentUser()
        if (user) saveCurrentUser({ ...user, mustChangePassword: true })
        setSessionVersion((version) => version + 1)
      }
    }
    window.addEventListener('popstate', onPopState)
    window.addEventListener(sessionEvent, onSession)

    // Sign out after 30 minutes without any clicks, typing, scrolling or touches (in any tab).
    let lastWrite = 0
    const onActivity = () => {
      if (Date.now() - lastWrite < 15_000 || !getCurrentUser()) return // throttle the storage writes
      lastWrite = Date.now()
      touchActivity()
    }
    const activityEvents = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove']
    activityEvents.forEach((name) => window.addEventListener(name, onActivity, { passive: true, capture: true }))
    const idleCheck = window.setInterval(() => {
      const onProtectedPage = protectedAreas.some(([prefix]) => window.location.pathname.startsWith(prefix))
      if (onProtectedPage && !getCurrentUser()) window.dispatchEvent(new CustomEvent(sessionEvent, { detail: 'signed-out' }))
    }, 30_000)
    // Ask the server who is signed in. Nothing about the user is stored in the browser, so this runs on every page load.
    restoreSession().finally(() => {
      setSessionChecked(true)
      window.dispatchEvent(new Event('cems-staff-data-change')) // Staff screens load their data once the user is known
    })
    return () => {
      window.removeEventListener('popstate', onPopState)
      window.removeEventListener(sessionEvent, onSession)
      activityEvents.forEach((name) => window.removeEventListener(name, onActivity, { capture: true }))
      window.clearInterval(idleCheck)
    }
  }, [])

  const navigate = (to) => {
    window.history.pushState({}, '', to)
    setPath(to)
  }

  // Admin welcome landing page — same as login
  if (path === '/admin' || path === '/login') return <Login setPath={setPath} />
  if (path === '/superadmin') return <Login setPath={setPath} />
  if (path === '/forgot-password') return <ForgotPassword setPath={setPath} />

  // Route guard: every page outside the login page needs a valid database session for its role.
  const area = protectedAreas.find(([prefix]) => path.startsWith(prefix))
  if (area && !sessionChecked) return null
  if (area && !isLoggedInAs(area[1])) {
    navigate('/login')
    return null
  }
  // A temporary password must be replaced before anything else (the API enforces the same rule).
  if (area && getCurrentUser()?.mustChangePassword) {
    return <ForcedPasswordChange onDone={() => setSessionVersion((version) => version + 1)} />
  }
  const detailId = (prefix) => (path.startsWith(prefix) && /^\d+$/.test(path.slice(prefix.length)) ? path.slice(prefix.length) : null)
  for (const [base, Equipment, MaintenancePage] of [['/admin', ManageEquipment, Maintenance], ['/superadmin', SuperAdminManageEquipment, SuperAdminMaintenance]]) {
    const equipmentId = detailId(`${base}/equipment/`)
    if (equipmentId) return <Equipment setPath={setPath} equipmentId={equipmentId} />
    const requestId = detailId(`${base}/maintenance/`)
    if (requestId) return <MaintenancePage setPath={setPath} requestId={requestId} />
  }

  if (path === '/admin/dashboard') return <AdminDashboard setPath={setPath} />
  if (path === '/admin/equipment') return <ManageEquipment setPath={setPath} />
  if (path === '/admin/maintenance') return <Maintenance setPath={setPath} />
  if (path === '/admin/inspections') return <Inspections setPath={setPath} />
  if (path === '/admin/schedule') return <Schedule setPath={setPath} />
  if (path === '/admin/reports') return <Reports setPath={setPath} />
  if (path === '/admin/retirement') return <RetirementAssessment setPath={setPath} />
  if (path === '/admin/activity') return <ActivityLogs setPath={setPath} />
  if (path === '/admin/notifications') return <Notifications setPath={setPath} />
  if (path === '/admin/users/add') return <AddUser setPath={setPath} />
  if (path === '/admin/users') return <ManageUsers setPath={setPath} />
  if (path === '/superadmin/dashboard') return <SuperAdminDashboard setPath={setPath} />
  if (path === '/superadmin/equipment') return <SuperAdminManageEquipment setPath={setPath} />
  if (path === '/superadmin/maintenance') return <SuperAdminMaintenance setPath={setPath} />
  if (path === '/superadmin/inspections') return <SuperAdminInspections setPath={setPath} />
  if (path === '/superadmin/schedule') return <SuperAdminSchedule setPath={setPath} />
  if (path === '/superadmin/reports') return <SuperAdminReports setPath={setPath} />
  if (path === '/superadmin/retirement') return <SuperAdminRetirementAssessment setPath={setPath} />
  if (path === '/superadmin/activity') return <SuperAdminActivityLogs setPath={setPath} />
  if (path === '/superadmin/notifications') return <SuperAdminNotifications setPath={setPath} />
  if (path === '/superadmin/users/add') return <SuperAdminAddUser setPath={setPath} />
  if (path === '/superadmin/users') return <SuperAdminManageUsers setPath={setPath} />
  if (path === '/superadmin/password-resets') return <SuperAdminPasswordResets setPath={setPath} />
  if (path === '/superadmin/departments') return <SuperAdminDepartments setPath={setPath} />
  if (path === '/superadmin/settings') return <SuperAdminSettings setPath={setPath} />
  if (path === '/superadmin/categories') return <SuperAdminEquipmentCategories setPath={setPath} />
  if (path === '/staff' || path === '/staff/dashboard') return <StaffDashboard setPath={setPath} />
  if (path.startsWith('/staff/notifications/')) {
    return <StaffNotifications setPath={setPath} reportId={path.slice('/staff/notifications/'.length)} />
  }
  if (path === '/staff/notifications') return <StaffNotifications setPath={setPath} />
  if (path.startsWith('/staff/repair/')) {
    const [ticketId, view] = path.slice('/staff/repair/'.length).split('/')
    return <StaffRepair setPath={setPath} ticketId={ticketId} showResult={view === 'result'} />
  }
  if (path === '/staff/inventory') return <StaffInventory setPath={setPath} />
  if (path.startsWith('/staff/inventory/')) {
    return <StaffItemLog setPath={setPath} assetId={path.slice('/staff/inventory/'.length)} />
  }
  if (path === '/staff/calendar') return <StaffCalendar setPath={setPath} />
  if (path === '/staff/scan') return <StaffScan setPath={setPath} />
  if (path === '/staff/profile') return <StaffProfile setPath={setPath} />
  return <Login setPath={setPath} />
}

export default App
