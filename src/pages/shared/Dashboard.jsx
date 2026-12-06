import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { formatDate, formatPeso } from './equipment/equipmentForm.js'
import { formatDateTime, readSignedInUser } from './users/userHelpers.js'

const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '0%')

/**
 * Dashboard for Administrators (own department) and the SuperAdmin (whole campus).
 * Every number comes from GET /api/dashboard; nothing is hard-coded.
 */
function Dashboard({ Layout, setPath, basePath }) {
  const isSuperAdmin = readSignedInUser()?.role === 'SuperAdmin'
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    apiFetch('/dashboard')
      .then((result) => { if (!cancelled) setData(result) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
    return () => { cancelled = true }
  }, [])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const layoutProps = isSuperAdmin
    ? { title: 'Campus Overview', subtitle: 'Equipment, maintenance and spending across all departments' }
    : { title: 'Department Overview', subtitle: 'Equipment, maintenance and spending in your department' }

  if (!data) {
    return (
      <Layout setPath={setPath} active="dashboard" {...layoutProps}>
        <section className="admin-panel">
          {error ? <p className="save-error" role="alert">{error}</p> : <p className="form-note" role="status">Loading dashboard…</p>}
        </section>
      </Layout>
    )
  }

  const { assets, openRequests } = data
  const openTotal = openRequests.unassigned + openRequests.assigned + openRequests.inProgress + openRequests.forReview
  const highestCost = Math.max(...data.monthlyRepairCosts.map((month) => month.total), 0)
  const departmentsWithoutAdmin = (data.departments || []).filter((department) => department.isActive && department.administrators === 0)
  const nothingToDo = !openRequests.unassigned && !openRequests.forReview && !data.overdueInspections && !data.warrantyExpiringCount && !departmentsWithoutAdmin.length

  return (
    <Layout setPath={setPath} active="dashboard" {...layoutProps}>
      <div className="dashboard-page">
        <div className="stat-grid dashboard-kpis">
          <article><div><span>Total Equipment</span><strong>{assets.total}</strong><small>{formatPeso(assets.acquisitionValue)} acquisition value</small></div></article>
          <article><div><span>Available</span><strong>{assets.available}</strong><small>{percent(assets.available, assets.total)} of equipment ready for use</small></div></article>
          <article><div><span>Under Maintenance</span><strong>{assets.underMaintenance}</strong><small>{assets.outOfService} out of service</small></div></article>
          <article><div><span>Open Maintenance Requests</span><strong>{openTotal}</strong><small className={openRequests.unassigned ? 'trend-warning' : undefined}>{openRequests.unassigned} waiting to be assigned</small></div></article>
        </div>

        {isSuperAdmin && (
          <section className="admin-panel dashboard-departments">
            <div className="panel-heading"><div><h2>Departments</h2><p>Active equipment and open work per department</p></div><button onClick={() => navigate(`${basePath}/departments`)}>Manage</button></div>
            <div className="data-table">
              <table>
                <thead><tr><th>DEPARTMENT</th><th>EQUIPMENT</th><th>UNDER MAINTENANCE</th><th>OPEN REQUESTS</th><th>ADMINISTRATORS</th></tr></thead>
                <tbody>{data.departments.map((department) => (
                  <tr key={department.departmentId}>
                    <td><strong>{department.code}</strong> <small>{department.name}</small>{!department.isActive && <small> · Inactive</small>}</td>
                    <td>{department.assets}</td>
                    <td>{department.underMaintenance}</td>
                    <td>{department.openRequests}</td>
                    <td>{department.administrators || <span className="status-badge inspection">None</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        )}

        <div className="dashboard-columns">
          <div className="dashboard-primary-column">
            <section className="admin-panel chart-panel">
              <div className="panel-heading"><div><h2>Monthly Repair Expenses</h2><p>Completed repairs, last 6 months</p></div><button onClick={() => navigate(`${basePath}/reports`)}>View Reports</button></div>
              {highestCost === 0 ? (
                <p className="empty-state">No repair costs recorded in the last 6 months.</p>
              ) : (
                <div className="bar-chart">{data.monthlyRepairCosts.map((month) => (
                  <div className="bar-column" key={month.month} title={`${month.month}: ${formatPeso(month.total)}`}>
                    <i style={{ height: `${Math.max(2, (month.total / highestCost) * 100)}%` }} />
                    <span>{month.month.slice(0, 3)}</span>
                  </div>
                ))}</div>
              )}
            </section>
            <section className="admin-panel">
              <div className="panel-heading"><div><h2>Recent Activity</h2><p>Latest equipment changes</p></div><button onClick={() => navigate(`${basePath}/equipment`)}>Equipment Inventory</button></div>
              {data.recentActivity.length === 0 ? (
                <p className="empty-state">No activity yet.</p>
              ) : (
                <div className="data-table"><table>
                  <thead><tr><th>WHAT</th><th>DETAILS</th><th>BY</th><th>WHEN</th></tr></thead>
                  <tbody>{data.recentActivity.map((entry, index) => (
                    <tr key={index}><td><strong>{entry.activityType}</strong></td><td>{entry.activityDescription}</td><td>{entry.performedBy || 'System'}</td><td>{formatDateTime(entry.activityAt)}</td></tr>
                  ))}</tbody>
                </table></div>
              )}
            </section>
          </div>

          <aside className="dashboard-side-column">
            <section className="admin-panel action-required">
              <div className="panel-heading"><div><h2>Needs Attention</h2></div></div>
              {nothingToDo && <p className="form-note">Nothing needs attention right now.</p>}
              {openRequests.unassigned > 0 && (
                <button className="action-notice" onClick={() => navigate(`${basePath}/maintenance?tab=Unassigned`)}>
                  <span>⚒</span><div><strong>{openRequests.unassigned} unassigned maintenance request{openRequests.unassigned === 1 ? '' : 's'}</strong><small>Assign a technician to start the repair</small></div><b>›</b>
                </button>
              )}
              {openRequests.forReview > 0 && (
                <button className="action-notice" onClick={() => navigate(`${basePath}/maintenance?tab=For%20review`)}>
                  <span>✓</span><div><strong>{openRequests.forReview} repair{openRequests.forReview === 1 ? '' : 's'} waiting for review</strong><small>{isSuperAdmin ? 'The department Administrator approves or returns them' : 'Approve or return the repair report to close the request'}</small></div><b>›</b>
                </button>
              )}
              {data.overdueInspections > 0 && (
                <button className="action-notice" onClick={() => navigate(`${basePath}/inspections`)}>
                  <span>⏱</span><div><strong>{data.overdueInspections} overdue inspection{data.overdueInspections === 1 ? '' : 's'}</strong><small>The scheduled date passed without a recorded result</small></div><b>›</b>
                </button>
              )}
              {data.warrantyExpiringCount > 0 && (
                <button className="action-notice" onClick={() => navigate(`${basePath}/equipment`)}>
                  <span>▤</span>
                  <div>
                    <strong>{data.warrantyExpiringCount} warrant{data.warrantyExpiringCount === 1 ? 'y expires' : 'ies expire'} within 30 days</strong>
                    <small>{data.warrantyExpiring.map((item) => `${item.assetCode} (${formatDate(item.warrantyExpiry)})`).join(', ')}</small>
                  </div>
                  <b>›</b>
                </button>
              )}
              {departmentsWithoutAdmin.length > 0 && (
                <button className="action-notice" onClick={() => navigate(`${basePath}/users/add`)}>
                  <span>👤</span><div><strong>{departmentsWithoutAdmin.map((department) => department.code).join(', ')} {departmentsWithoutAdmin.length === 1 ? 'has' : 'have'} no Administrator</strong><small>Create one so the department can register equipment</small></div><b>›</b>
                </button>
              )}
            </section>
            <section className="admin-panel calendar-summary-panel">
              <div className="panel-heading"><div><h2>Upcoming Schedules</h2></div><button onClick={() => navigate(`${basePath}/schedule`)}>View Calendar</button></div>
              {data.upcomingSchedules.length === 0 && <p className="form-note">No upcoming schedules.</p>}
              {data.upcomingSchedules.map((schedule) => (
                <button className="schedule-summary" key={schedule.scheduleId} onClick={() => navigate(`${basePath}/schedule`)}>
                  <time>{formatDate(schedule.scheduleDate).slice(0, 6)}</time>
                  <div><strong>{schedule.title}</strong><small>{schedule.scheduleType} · {schedule.startTime.slice(0, 5)}–{schedule.endTime.slice(0, 5)}</small></div>
                </button>
              ))}
            </section>
          </aside>
        </div>
      </div>
    </Layout>
  )
}

export default Dashboard
