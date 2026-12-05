import AdminLayout from './adminLayout.jsx'
import SharedManageEquipment from '../shared/equipment/ManageEquipment.jsx'

function ManageEquipment(props) {
  return <SharedManageEquipment Layout={AdminLayout} basePath="/admin" {...props} />
}

export default ManageEquipment
