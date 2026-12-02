import AdminLayout from './adminLayout.jsx'
import SharedManageUsers from '../shared/users/ManageUsers.jsx'

function ManageUsers({ setPath }) {
  return <SharedManageUsers Layout={AdminLayout} setPath={setPath} basePath="/admin" />
}

export default ManageUsers
