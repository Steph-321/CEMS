import { useEffect, useState } from 'react'
import StaffLayout, { StaffIcon } from './StaffLayout.jsx'
import { useStaffData } from './useStaffData.js'
import { apiFetch } from '../../api/client.js'
import { getCurrentUser } from '../auth/localAuth.js'
import { downloadReportPdf } from '../../utils/reportPdf.js'
import { STATUS_CONFIG } from './staffStatusConfig.js'

const tabs = [
  { id: 'history', label: 'History' },
  { id: 'repairs', label: 'Repair requests' },
]

const when = (value) => (value ? new Date(value).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const peso = (value) => (value === '' || value == null ? 'Not recorded' : `₱${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`)

/** One item's real record: its activity history (GET /api/equipment/{id}/history) and its repair requests. */
function ItemLog({ setPath, assetId }) {
  const [activeTab, setActiveTab] = useState('history')
  const { assets, tasks, loading } = useStaffData()
  const equipment = assets.find((asset) => asset.id === assetId)
  const repairs = tasks.filter((task) => task.assetId === assetId)
  const [history, setHistory] = useState({ rows: [], error: '', loaded: false })

  useEffect(() => {
    if (!equipment?.equipmentId) return undefined
    let cancelled = false
    apiFetch(`/equipment/${equipment.equipmentId}/history`)
      .then((rows) => { if (!cancelled) setHistory({ rows: rows || [], error: '', loaded: true }) })
      .catch((error) => { if (!cancelled) setHistory({ rows: [], error: error.message, loaded: true }) })
    return () => { cancelled = true }
  }, [equipment?.equipmentId])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  if (!equipment) {
    return (
      <StaffLayout setPath={setPath} activePath="inventory">
        <section className="staff-repair-not-found">
          <h1>{loading ? 'Loading item…' : 'Item not found'}</h1>
          {!loading && <p>No item with equipment ID “{assetId}” is in your department's inventory.</p>}
          <button type="button" onClick={() => navigate('/staff/inventory')}>Back to inventory</button>
        </section>
      </StaffLayout>
    )
  }

  const exportLog = () => {
    downloadReportPdf(`${equipment.id}-item-log.pdf`, {
      title: 'Item Log',
      subtitle: `${equipment.name}  |  ${equipment.id}`,
      meta: [
        ['Item', `${equipment.name} (${equipment.id})`],
        ['Location', equipment.location],
        ['Status', STATUS_CONFIG[equipment.status]?.label || equipment.status],
        ['Generated', new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })],
      ],
      preparedBy: getCurrentUser()?.name || '',
      tables: [
        { title: 'History', headers: ['Date', 'Activity', 'Details', 'By'], rows: history.rows.map((row) => [when(row.activityAt), row.activityType, row.activityDescription, row.performedBy || 'System']), empty: 'No recorded activity.' },
        { title: 'Repair requests', headers: ['Request', 'Issue', 'Severity', 'Status', 'Technician', 'Submitted'], rows: repairs.map((task) => [task.id, task.issue, task.severity, STATUS_CONFIG[task.status]?.label || task.status, task.technician, task.date]), empty: 'No repair requests.' },
      ],
    })
  }

  return (
    <StaffLayout setPath={setPath} activePath="inventory">
      <div className="staff-item-log">
        <button type="button" className="staff-item-log-back" onClick={() => navigate('/staff/inventory')}>
          <span aria-hidden="true">←</span>
          Inventory
        </button>

        <section className="staff-item-log-summary">
          <span className="staff-item-log-summary-icon"><StaffIcon name="computer" /></span>
          <div>
            <h1>{equipment.name}</h1>
            <p>{equipment.model || equipment.category}</p>
            <dl>
              <div><dt>Equipment ID</dt><dd>{equipment.id}</dd></div>
              <div><dt>Location</dt><dd>{equipment.location}</dd></div>
              <div><dt>Status</dt><dd>{STATUS_CONFIG[equipment.status]?.label || equipment.status}</dd></div>
              <div><dt>Condition</dt><dd>{equipment.condition || 'Not recorded'}</dd></div>
              <div><dt>Cost</dt><dd>{peso(equipment.cost)}</dd></div>
              <div><dt>Warranty until</dt><dd>{equipment.warranty === 'None' ? 'None' : new Date(equipment.warranty).toLocaleDateString()}</dd></div>
            </dl>
          </div>
        </section>

        <div className="staff-item-log-tabs" role="tablist" aria-label="Item log">
          {tabs.map((tab) => (
            <button type="button" key={tab.id} role="tab" aria-selected={activeTab === tab.id} className={activeTab === tab.id ? 'active' : ''} onClick={() => setActiveTab(tab.id)}>
              {tab.label}{tab.id === 'repairs' && repairs.length ? ` (${repairs.length})` : ''}
            </button>
          ))}
        </div>

        <section className="staff-item-log-card" role="tabpanel">
          {activeTab === 'history' ? (
            !history.loaded ? <p className="staff-item-log-empty">Loading history…</p>
              : history.error ? <p className="staff-scan-error" role="alert">{history.error}</p>
                : history.rows.length ? (
                  <ol className="staff-item-log-list">
                    {history.rows.map((row, index) => (
                      <li key={index}>
                        <strong>{row.activityType}</strong>
                        <p>{row.activityDescription}</p>
                        <small>{when(row.activityAt)} · {row.performedBy || 'System'}</small>
                      </li>
                    ))}
                  </ol>
                ) : <p className="staff-item-log-empty">No recorded activity for this item yet.</p>
          ) : repairs.length ? (
            <ol className="staff-item-log-list">
              {repairs.map((task) => (
                <li key={task.id}>
                  <strong>{task.id} · {task.issue}</strong>
                  <p>{task.description || 'No description given.'}</p>
                  <small>{STATUS_CONFIG[task.status]?.label || task.status} · {task.severity} · {task.technician} · {task.date}</small>
                </li>
              ))}
            </ol>
          ) : <p className="staff-item-log-empty">No repair requests for this item.</p>}
        </section>

        <button type="button" className="staff-item-log-export" onClick={exportLog} disabled={!history.loaded}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3" />
          </svg>
          Export log (PDF)
        </button>
      </div>
    </StaffLayout>
  )
}

export default ItemLog
