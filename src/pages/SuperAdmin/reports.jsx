import SuperAdminLayout from './superAdminLayout.jsx'
import SharedReports from '../shared/reports/Reports.jsx'

function Reports({ setPath }) {
  return <SharedReports Layout={SuperAdminLayout} setPath={setPath} />
}

export default Reports
