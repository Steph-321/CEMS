import { lazy, useEffect, useState } from 'react'
import Login from './pages/auth/login.jsx'
const AdminDashboard = lazy(() => import('./pages/admin/dashboard.jsx'))
const ManageEquipment = lazy(() => import('./pages/admin/manageEquipment.jsx'))
const EquipmentCategories = lazy(() => import('./pages/admin/equipmentCategories.jsx'))
const EquipmentStatus = lazy(() => import('./pages/admin/equipmentStatus.jsx'))
const Maintenance = lazy(() => import('./pages/admin/maintenance.jsx'))
const Inspections = lazy(() => import('./pages/admin/inspections.jsx'))
const Schedule = lazy(() => import('./pages/admin/schedule.jsx'))
const Reports = lazy(() => import('./pages/admin/reports.jsx'))
const RetirementAssessment = lazy(() => import('./pages/admin/retirementAssessment.jsx'))
const ActivityLogs = lazy(() => import('./pages/admin/activityLogs.jsx'))
const Notifications = lazy(() => import('./pages/admin/notifications.jsx'))
const ManageUsers = lazy(() => import('./pages/admin/manageUsers.jsx'))
const AddUser = lazy(() => import('./pages/admin/addUser.jsx'))
const Settings = lazy(() => import('./pages/admin/settings.jsx'))
const SuperAdminDashboard = lazy(() => import('./pages/SuperAdmin/dashboard.jsx'))
const SuperAdminManageEquipment = lazy(() => import('./pages/SuperAdmin/manageEquipment.jsx'))
const SuperAdminEquipmentCategories = lazy(() => import('./pages/SuperAdmin/equipmentCategories.jsx'))
const SuperAdminEquipmentStatus = lazy(() => import('./pages/SuperAdmin/equipmentStatus.jsx'))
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
const StaffDashboard = lazy(() => import('./pages/staff/dashboard.jsx'))
const StaffNotifications = lazy(() => import('./pages/staff/notifications.jsx'))
const StaffInventory = lazy(() => import('./pages/staff/inventory.jsx'))
const StaffCalendar = lazy(() => import('./pages/staff/calendar.jsx'))
const StaffScan = lazy(() => import('./pages/staff/scan.jsx'))
const StaffProfile = lazy(() => import('./pages/staff/profile.jsx'))
const StaffItemLog = lazy(() => import('./pages/staff/itemLog.jsx'))
const StaffRepair = lazy(() => import('./pages/staff/staffRepair.jsx'))
import { getCurrentUser } from './pages/auth/localAuth.js'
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
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = (to) => {
    window.history.pushState({}, '', to)
    setPath(to)
  }

  // Admin welcome landing page — same as login
  if (path === '/admin' || path === '/login') return <Login setPath={setPath} />
  if (path === '/superadmin') return <Login setPath={setPath} />

  // Route guard: every page outside the login page needs a valid database session for its role.
  const area = protectedAreas.find(([prefix]) => path.startsWith(prefix))
  if (area && !isLoggedInAs(area[1])) {
    navigate('/login')
    return null
  }

  if (path === '/admin/dashboard') return <AdminDashboard setPath={setPath} />
  if (path === '/admin/equipment') return <ManageEquipment setPath={setPath} />
  if (path === '/admin/categories') return <EquipmentCategories setPath={setPath} />
  if (path === '/admin/status') return <EquipmentStatus setPath={setPath} />
  if (path === '/admin/maintenance') return <Maintenance setPath={setPath} />
  if (path === '/admin/inspections') return <Inspections setPath={setPath} />
  if (path === '/admin/schedule') return <Schedule setPath={setPath} />
  if (path === '/admin/reports') return <Reports setPath={setPath} />
  if (path === '/admin/retirement') return <RetirementAssessment setPath={setPath} />
  if (path === '/admin/activity') return <ActivityLogs setPath={setPath} />
  if (path === '/admin/notifications') return <Notifications setPath={setPath} />
  if (path === '/admin/users/add') return <AddUser setPath={setPath} />
  if (path === '/admin/users') return <ManageUsers setPath={setPath} />
  if (path === '/admin/settings') return <Settings setPath={setPath} />
  if (path === '/superadmin/dashboard') return <SuperAdminDashboard setPath={setPath} />
  if (path === '/superadmin/equipment') return <SuperAdminManageEquipment setPath={setPath} />
  if (path === '/superadmin/categories') return <SuperAdminEquipmentCategories setPath={setPath} />
  if (path === '/superadmin/status') return <SuperAdminEquipmentStatus setPath={setPath} />
  if (path === '/superadmin/maintenance') return <SuperAdminMaintenance setPath={setPath} />
  if (path === '/superadmin/inspections') return <SuperAdminInspections setPath={setPath} />
  if (path === '/superadmin/schedule') return <SuperAdminSchedule setPath={setPath} />
  if (path === '/superadmin/reports') return <SuperAdminReports setPath={setPath} />
  if (path === '/superadmin/retirement') return <SuperAdminRetirementAssessment setPath={setPath} />
  if (path === '/superadmin/activity') return <SuperAdminActivityLogs setPath={setPath} />
  if (path === '/superadmin/notifications') return <SuperAdminNotifications setPath={setPath} />
  if (path === '/superadmin/users/add') return <SuperAdminAddUser setPath={setPath} />
  if (path === '/superadmin/users') return <SuperAdminManageUsers setPath={setPath} />
  if (path === '/superadmin/departments') return <SuperAdminDepartments setPath={setPath} />
  if (path === '/superadmin/settings') return <SuperAdminSettings setPath={setPath} />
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
