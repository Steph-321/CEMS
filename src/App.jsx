import { useEffect, useState } from 'react'
import Login from './pages/auth/login.jsx'
import AdminDashboard from './pages/admin/dashboard.jsx'
import ManageEquipment from './pages/admin/manageEquipment.jsx'
import EquipmentCategories from './pages/admin/equipmentCategories.jsx'
import EquipmentStatus from './pages/admin/equipmentStatus.jsx'
import Maintenance from './pages/admin/maintenance.jsx'
import Inspections from './pages/admin/inspections.jsx'
import Schedule from './pages/admin/schedule.jsx'
import Reports from './pages/admin/reports.jsx'
import RetirementAssessment from './pages/admin/retirementAssessment.jsx'
import ActivityLogs from './pages/admin/activityLogs.jsx'
import Notifications from './pages/admin/notifications.jsx'
import ManageUsers from './pages/admin/manageUsers.jsx'
import AddUser from './pages/admin/addUser.jsx'
import Settings from './pages/admin/settings.jsx'
import SuperAdminDashboard from './pages/SuperAdmin/dashboard.jsx'
import SuperAdminManageEquipment from './pages/SuperAdmin/manageEquipment.jsx'
import SuperAdminEquipmentCategories from './pages/SuperAdmin/equipmentCategories.jsx'
import SuperAdminEquipmentStatus from './pages/SuperAdmin/equipmentStatus.jsx'
import SuperAdminMaintenance from './pages/SuperAdmin/maintenance.jsx'
import SuperAdminInspections from './pages/SuperAdmin/inspections.jsx'
import SuperAdminSchedule from './pages/SuperAdmin/schedule.jsx'
import SuperAdminReports from './pages/SuperAdmin/reports.jsx'
import SuperAdminRetirementAssessment from './pages/SuperAdmin/retirementAssessment.jsx'
import SuperAdminActivityLogs from './pages/SuperAdmin/activityLogs.jsx'
import SuperAdminNotifications from './pages/SuperAdmin/notifications.jsx'
import SuperAdminManageUsers from './pages/SuperAdmin/manageUsers.jsx'
import SuperAdminAddUser from './pages/SuperAdmin/addUser.jsx'
import SuperAdminSettings from './pages/SuperAdmin/settings.jsx'
import SuperAdminDepartments from './pages/SuperAdmin/departments.jsx'
import StaffDashboard from './pages/staff/dashboard.jsx'
import StaffNotifications from './pages/staff/notifications.jsx'
import StaffInventory from './pages/staff/inventory.jsx'
import StaffCalendar from './pages/staff/calendar.jsx'
import StaffScan from './pages/staff/scan.jsx'
import StaffProfile from './pages/staff/profile.jsx'
import StaffItemLog from './pages/staff/itemLog.jsx'
import StaffRepair from './pages/staff/staffRepair.jsx'
import { getCurrentUser } from './pages/auth/localAuth.js'
import './App.css'

function isAdminLoggedIn() {
  try {
    const user = getCurrentUser()
    return user !== null && user.role === 'Administrator'
  } catch {
    return false
  }
}

function isSuperAdminLoggedIn() {
  try {
    const user = getCurrentUser()
    return user !== null && user.role === 'SuperAdmin'
  } catch {
    return false
  }
}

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

  // Admin route guard — any /admin/* requires an active admin session
  if (path.startsWith('/admin/')) {
    if (!isAdminLoggedIn()) {
      navigate('/login')
      return null
    }
  }

  if (path.startsWith('/superadmin/')) {
    if (!isSuperAdminLoggedIn()) {
      navigate('/login')
      return null
    }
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
