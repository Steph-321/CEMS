import AdminLayout from './adminLayout.jsx'
import Shared from '../shared/ActivityLog.jsx'

function Page(props) {
  return <Shared Layout={AdminLayout} basePath="/admin" {...props} />
}

export default Page
