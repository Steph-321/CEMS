import SuperAdminLayout from './superAdminLayout.jsx'
import Shared from '../shared/Inspections.jsx'

function Page(props) {
  return <Shared Layout={SuperAdminLayout} basePath="/superadmin" {...props} />
}

export default Page
