import AdminLayout from './adminLayout.jsx'
import SharedAddUser from '../shared/users/AddUser.jsx'

function AddUser({ setPath }) {
  return <SharedAddUser Layout={AdminLayout} setPath={setPath} basePath="/admin" />
}

export default AddUser
