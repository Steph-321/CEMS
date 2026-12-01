import AdminLayout from './adminLayout.jsx'
import SharedNotifications from '../shared/Notifications.jsx'

function Notifications({ setPath }) {
  return <SharedNotifications Layout={AdminLayout} setPath={setPath} basePath="/admin" />
}

export default Notifications
