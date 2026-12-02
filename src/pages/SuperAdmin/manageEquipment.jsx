import SuperAdminLayout from './superAdminLayout.jsx'
import SharedManageEquipment from '../shared/equipment/ManageEquipment.jsx'

function ManageEquipment({ setPath }) {
  return <SharedManageEquipment Layout={SuperAdminLayout} setPath={setPath} basePath="/superadmin" />
}

export default ManageEquipment
