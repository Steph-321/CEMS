import SuperAdminLayout from './superAdminLayout.jsx'
import SharedAddUser from '../shared/users/AddUser.jsx'

function AddUser({ setPath }) {
  return <SharedAddUser Layout={SuperAdminLayout} setPath={setPath} basePath="/superadmin" />
}

export default AddUser
