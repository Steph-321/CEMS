import AdminLayout from './adminLayout.jsx'
import SharedMaintenance from '../shared/maintenance/Maintenance.jsx'

function Maintenance({ setPath }) {
  return <SharedMaintenance Layout={AdminLayout} setPath={setPath} />
}

export default Maintenance
