import SuperAdminLayout from './superAdminLayout.jsx'
import SharedManageEquipment from '../shared/equipment/ManageEquipment.jsx'

function ManageEquipment(props) {
  return <SharedManageEquipment Layout={SuperAdminLayout} basePath="/superadmin" {...props} />
}

export default ManageEquipment
