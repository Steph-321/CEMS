import SuperAdminLayout from './superAdminLayout.jsx'
import Shared from '../shared/Categories.jsx'

function Page(props) {
  return <Shared Layout={SuperAdminLayout} basePath="/superadmin" {...props} />
}

export default Page
