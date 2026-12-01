import SuperAdminLayout from './superAdminLayout.jsx'
import SharedNotifications from '../shared/Notifications.jsx'

function Notifications({ setPath }) {
  return <SharedNotifications Layout={SuperAdminLayout} setPath={setPath} basePath="/superadmin" />
}

export default Notifications
