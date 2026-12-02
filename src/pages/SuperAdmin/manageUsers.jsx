import SuperAdminLayout from './superAdminLayout.jsx'
import SharedManageUsers from '../shared/users/ManageUsers.jsx'

function ManageUsers({ setPath }) {
  return <SharedManageUsers Layout={SuperAdminLayout} setPath={setPath} basePath="/superadmin" />
}

export default ManageUsers
