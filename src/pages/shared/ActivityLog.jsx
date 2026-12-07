import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { toCsv } from '../../utils/csv.js'
import { formatDateTime, readSignedInUser } from './users/userHelpers.js'

const isoDate = (date) => date.toLocaleDateString('en-CA')
const daysAgo = (days) => { const date = new Date(); date.setDate(date.getDate() - days); return isoDate(date) }

/**
 * The audit trail from the database: who did what and when.
 * Administrator: own department. SuperAdmin: every department, or campus-wide events (settings, categories).
 */
function ActivityLog({ Layout, setPath }) {
  const isSuperAdmin = readSignedInUser()?.role === 'SuperAdmin'
  const [range, setRange] = useState({ from: daysAgo(30), to: isoDate(new Date()) })
  const [departmentId, setDepartmentId] = useState('')
  const [departments, setDepartments] = useState([])
  const [data, setData] = useState({ items: [], truncated: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [type, setType] = useState('All activity')

  useEffect(() => {
    if (!isSuperAdmin) return undefined
    let cancelled = false
    apiFetch('/department').then((list) => { if (!cancelled) setDepartments(list) }).catch(() => {})
    return () => { cancelled = true }
  }, [isSuperAdmin])

  useEffect(() => {
    let cancelled = false
    const query = new URLSearchParams({ from: range.from, to: range.to })
    if (departmentId) query.set('departmentId', departmentId)
    apiFetch(`/activity?${query}`)
      .then((result) => { if (!cancelled) { setData(result); setError('') } })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [range, departmentId])

  const types = useMemo(() => [...new Set(data.items.map((item) => item.activityType))].sort(), [data.items])
  const shown = useMemo(() => {
    const query = search.trim().toLowerCase()
    return data.items.filter((item) => (type === 'All activity' || item.activityType === type)
      && (!query || [item.activityDescription, item.performedBy, item.assetCode].some((value) => value?.toLowerCase().includes(query))))
  }, [data.items, search, type])

  const downloadCsv = () => {
    const csv = toCsv(['When', 'Activity', 'Details', 'By', 'Role', 'Equipment', 'Department'],
      shown.map((item) => [formatDateTime(item.activityAt), item.activityType, item.activityDescription, item.performedBy || 'System', item.performedByRole || '', item.assetCode || '', item.departmentCode || '']))
    const url = URL.createObjectURL(new Blob([String.fromCharCode(0xFEFF) + csv], { type: 'text/csv;charset=utf-8' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: `activity-log_${range.from}_to_${range.to}.csv` })
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Layout setPath={setPath} active="activity" title="Activity Log" subtitle={isSuperAdmin ? 'Every recorded action across the campus' : 'Every recorded action in your department'}
      actions={<button className="secondary-action" onClick={downloadCsv} disabled={!shown.length}>Download CSV</button>}>
      {error && <p className="save-error" role="alert">{error}</p>}
      <section className="admin-panel">
        <div className="table-toolbar activity-log-toolbar">
          <label>From<input type="date" value={range.from} max={range.to} onChange={(event) => event.target.value && setRange({ ...range, from: event.target.value })} /></label>
          <label>To<input type="date" value={range.to} min={range.from} onChange={(event) => event.target.value && setRange({ ...range, to: event.target.value })} /></label>
          {isSuperAdmin && (
            <select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} aria-label="Filter by department">
              <option value="">All departments</option>
              {departments.map((department) => <option key={department.departmentId} value={department.departmentId}>{department.code}</option>)}
            </select>
          )}
          <select value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by activity">
            <option>All activity</option>
            {types.map((option) => <option key={option}>{option}</option>)}
          </select>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search details, user, equipment…" aria-label="Search activity" />
        </div>
        {data.truncated && <p className="form-note">Showing the newest 1,000 entries. Narrow the dates to see older ones.</p>}
        <div className="data-table activity-log-table">
          <table>
            <thead><tr><th>WHEN</th><th>ACTIVITY</th><th>DETAILS</th><th>BY</th>{isSuperAdmin && <th>DEPT</th>}</tr></thead>
            <tbody>{shown.map((item) => (
              <tr key={item.activityId}>
                <td>{formatDateTime(item.activityAt)}</td>
                <td><strong>{item.activityType}</strong>{item.assetCode && <><br /><small>{item.assetCode}</small></>}</td>
                <td>{item.activityDescription}</td>
                <td>{item.performedBy || 'System'}{item.performedByRole && <><br /><small>{item.performedByRole === 'Staff' ? 'Technician' : item.performedByRole}</small></>}</td>
                {isSuperAdmin && <td>{item.departmentCode || 'Campus'}</td>}
              </tr>
            ))}</tbody>
          </table>
          {!shown.length && <div className="empty-state">{loading ? 'Loading activity…' : 'No activity in this period.'}</div>}
        </div>
      </section>
    </Layout>
  )
}

export default ActivityLog
