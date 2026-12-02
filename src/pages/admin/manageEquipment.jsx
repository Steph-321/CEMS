import AdminLayout from './adminLayout.jsx'
import SharedManageEquipment from '../shared/equipment/ManageEquipment.jsx'

function ManageEquipment({ setPath }) {
  return <SharedManageEquipment Layout={AdminLayout} setPath={setPath} basePath="/admin" />
}

export default ManageEquipment
