import { useState } from 'react'
import SuperAdminLayout from './superAdminLayout.jsx'
import { initialEquipment, initialTickets } from './adminData.jsx'

const monthlyCosts = [
  ['Jan', 28], ['Feb', 52], ['Mar', 34], ['Apr', 82], ['May', 65], ['Jun', 92],
]

const departments = [
  { acronym: 'COTE', locationTerms: ['BSIT', 'COMPUTER LABORATORY'] },
  { acronym: 'COED', locationTerms: ['COED'] },
  { acronym: 'CAS', locationTerms: ['CAS'] },
  { acronym: 'CHMT', locationTerms: ['CHMT'] },
]

function Dashboard({ setPath }) {
  const [selectedDepartment, setSelectedDepartment] = useState('')
  const departmentStats = departments.map(({ acronym, locationTerms }) => {
    const equipment = initialEquipment.filter((asset) => {
      const location = asset.location.toUpperCase()
      return locationTerms.some((term) => location.includes(term))
    })

    return {
      acronym,
      equipment,
      assetCount: equipment.length,
      maintenanceCount: equipment.filter((asset) => asset.status === 'Under Maintenance').length,
    }
  })
  const selectedStats = departmentStats.find(({ acronym }) => acronym === selectedDepartment)
  const maintenanceAssets = selectedStats?.equipment.filter((asset) => asset.status === 'Under Maintenance') || []
  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  return (
    <SuperAdminLayout setPath={setPath} active="dashboard" title="Department Overview">
      <div className="dashboard-page superadmin-dashboard">
        <div className="dashboard-context">
          <span>Equipment overview across departments</span>
          <strong>{initialEquipment.length} total assets</strong>
        </div>
        <div className="stat-grid dashboard-kpis superadmin-department-grid">
          {departmentStats.map(({ acronym, assetCount, maintenanceCount }) => (
            <button
              aria-pressed={selectedDepartment === acronym}
              className="superadmin-department-card"
              key={acronym}
              onClick={() => setSelectedDepartment(acronym)}
              type="button"
            >
              <div>
                <span>Department</span>
                <strong>{acronym}</strong>
                <small>{assetCount} tracked assets</small>
                <small>{maintenanceCount} under maintenance</small>
              </div>
            </button>
          ))}
        </div>
        <div className="superadmin-overview-grid">
          <section className="admin-panel superadmin-department-summary">
            <div className="panel-heading">
              <div>
                <h2>Department Summary</h2>
                <p>Counts are based on department or location labels saved with each asset.</p>
              </div>
            </div>
            <div className="data-table">
              <table>
                <thead>
                  <tr><th>DEPARTMENT</th><th>TRACKED ASSETS</th><th>UNDER MAINTENANCE</th></tr>
                </thead>
                <tbody>
                  {departmentStats.map(({ acronym, assetCount, maintenanceCount }) => (
                    <tr key={acronym}>
                      <td>
                        <button
                          aria-pressed={selectedDepartment === acronym}
                          className="department-summary-select"
                          onClick={() => setSelectedDepartment(acronym)}
                          type="button"
                        >
                          {acronym}
                        </button>
                      </td>
                      <td>{assetCount}</td>
                      <td>{maintenanceCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="admin-panel chart-panel">
            <div className="panel-heading">
              <div><h2>Monthly Repair Expenses</h2><p>₱50k · reported expenses by month</p></div>
              <button onClick={() => navigate('/superadmin/reports')} type="button">View Reports</button>
            </div>
            <div className="bar-chart">
              {monthlyCosts.map(([month, height]) => (
                <div className="bar-column" key={month}><i style={{ height: `${height}%` }} /><span>{month}</span></div>
              ))}
            </div>
          </section>
        </div>
        {selectedStats && (
          <section aria-live="polite" className="admin-panel superadmin-department-details">
            <div className="panel-heading">
              <div>
                <h2>{selectedStats.acronym} Assets</h2>
                <p>{selectedStats.assetCount} tracked assets</p>
              </div>
              <button className="secondary-action" onClick={() => setSelectedDepartment('')} type="button">Close</button>
            </div>
            <div className="department-maintenance-summary">
              <h3>Under Maintenance ({maintenanceAssets.length})</h3>
              {maintenanceAssets.length === 0 ? (
                <p>No assets are currently under maintenance.</p>
              ) : (
                <ul>
                  {maintenanceAssets.map((asset) => (
                    <li key={asset.id}><strong>{asset.name}</strong><span>{asset.id} · {asset.location}</span></li>
                  ))}
                </ul>
              )}
            </div>
            {selectedStats.equipment.length === 0 ? (
              <p className="department-empty-state">No assets are linked to {selectedStats.acronym} yet.</p>
            ) : (
              <div className="data-table">
                <table>
                  <thead>
                    <tr><th>ASSET ID</th><th>ASSET</th><th>LOCATION</th><th>STATUS</th></tr>
                  </thead>
                  <tbody>
                    {selectedStats.equipment.map((asset) => (
                      <tr key={asset.id}>
                        <td>{asset.id}</td>
                        <td><strong>{asset.name}</strong></td>
                        <td>{asset.location}</td>
                        <td><span className={`status-badge ${asset.status === 'Under Maintenance' ? 'maintenance' : 'available'}`}>{asset.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        <section className="admin-panel superadmin-activity-panel">
          <div className="panel-heading">
            <div><h2>Recent Activity Feed</h2><p>Latest changes and reports</p></div>
            <button onClick={() => navigate('/superadmin/maintenance')} type="button">View all</button>
          </div>
          <div className="data-table">
            <table>
              <thead>
                <tr><th>TICKET ID</th><th>ASSET NAME</th><th>DESCRIPTION</th><th>STATUS</th><th>TIMESTAMP</th></tr>
              </thead>
              <tbody>
                {initialTickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>{ticket.id}</td>
                    <td>{ticket.asset}</td>
                    <td>{ticket.issue}</td>
                    <td><span className={`status-badge ${ticket.status === 'Completed' ? 'available' : ticket.status === 'Assigned' ? 'maintenance' : 'inspection'}`}>{ticket.status}</span></td>
                    <td>{ticket.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </SuperAdminLayout>
  )
}

export default Dashboard
