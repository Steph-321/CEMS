import AdminLayout from './adminLayout.jsx'
import SharedReports from '../shared/reports/Reports.jsx'

function Reports({ setPath }) {
  return <SharedReports Layout={AdminLayout} setPath={setPath} />
}

export default Reports
