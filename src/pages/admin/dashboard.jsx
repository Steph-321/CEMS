import AdminLayout from './adminLayout.jsx'
import SharedDashboard from '../shared/Dashboard.jsx'

function Dashboard({ setPath }) {
  return <SharedDashboard Layout={AdminLayout} setPath={setPath} basePath="/admin" />
}

export default Dashboard
