import SuperAdminLayout from './superAdminLayout.jsx'
import SharedMaintenance from '../shared/maintenance/Maintenance.jsx'

function Maintenance({ setPath }) {
  return <SharedMaintenance Layout={SuperAdminLayout} setPath={setPath} />
}

export default Maintenance
