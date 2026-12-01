import SuperAdminLayout from './superAdminLayout.jsx'
import SharedDashboard from '../shared/Dashboard.jsx'

function Dashboard({ setPath }) {
  return <SharedDashboard Layout={SuperAdminLayout} setPath={setPath} basePath="/superadmin" />
}

export default Dashboard
