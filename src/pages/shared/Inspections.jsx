import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { StoredPhoto } from './Photo.jsx'
import { formatDateTime, readSignedInUser } from './users/userHelpers.js'

const outcomeBadge = { Passed: 'available', Conditional: 'maintenance', Failed: 'inspection' }
const today = () => new Date().toLocaleDateString('en-CA')

/**
 * Inspections from the database: appointments still waiting for a result, and recorded results.
 * Results are recorded on the Equipment Calendar (the appointment), so this page links there.
 */
function Inspections({ Layout, setPath, basePath }) {
  const isSuperAdmin = readSignedInUser()?.role === 'SuperAdmin'
  const [results, setResults] = useState([])
  const [schedules, setSchedules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState('All results')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(() => Number(new URLSearchParams(window.location.search).get('inspection')) || null)

  useEffect(() => {
    let cancelled = false
    Promise.all([apiFetch('/inspections'), apiFetch('/equipmentschedule')])
      .then(([inspectionList, scheduleList]) => {
        if (cancelled) return
        setResults(inspectionList)
        setSchedules(scheduleList)
      })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const go = (path) => { window.history.pushState({}, '', path); setPath(path) }

  // Inspection appointments on or before today that have no result yet.
  const waiting = useMemo(() => schedules
    .filter((schedule) => schedule.isInspection && !schedule.inspectionId && !schedule.archived
      && schedule.status !== 'Cancelled' && schedule.date <= today())
    .sort((a, b) => a.date.localeCompare(b.date)), [schedules])

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase()
    return results.filter((row) => (outcome === 'All results' || row.outcome === outcome)
      && (!query || [row.assetCode, row.equipmentName, row.inspector, row.findings, row.location]
        .some((value) => value?.toLowerCase().includes(query))))
  }, [results, outcome, search])

  const opened = results.find((row) => row.inspectionId === openId)

  return (
    <Layout setPath={setPath} active="inspections" title="Inspections" subtitle={isSuperAdmin ? 'Inspection results across all departments' : 'Inspection results in your department'}
      actions={!isSuperAdmin && <button className="primary-action" onClick={() => go(`${basePath}/schedule?create=inspection`)}>＋ Schedule inspection</button>}>
      {error && <p className="save-error" role="alert">{error}</p>}

      <section className="admin-panel">
        <div className="panel-heading"><div><h2>Waiting for a result ({waiting.length})</h2><p>The inspection date has come; the coordinating technician or an Administrator records the result on the calendar.</p></div></div>
        <div className="data-table">
          <table>
            <thead><tr><th>DATE</th><th>EQUIPMENT</th>{isSuperAdmin && <th>DEPT</th>}<th>COORDINATOR</th><th>STATUS</th><th></th></tr></thead>
            <tbody>{waiting.map((schedule) => (
              <tr key={schedule.id} className={schedule.status === 'Overdue' ? 'row-overdue' : undefined}>
                <td>{schedule.date}<br /><small>{schedule.start}–{schedule.end}</small></td>
                <td><strong>{schedule.title}</strong><br /><small>{schedule.equipment}</small></td>
                {isSuperAdmin && <td>{schedule.department}</td>}
                <td>{schedule.coordinator || '—'}</td>
                <td><span className={`status-badge ${schedule.status === 'Overdue' ? 'overdue' : 'maintenance'}`}>{schedule.status}</span></td>
                <td><button className="secondary-action" onClick={() => go(`${basePath}/schedule?schedule=${schedule.id}`)}>{isSuperAdmin ? 'View' : 'Record result'}</button></td>
              </tr>
            ))}</tbody>
          </table>
          {!waiting.length && <div className="empty-state">{loading ? 'Loading…' : 'No inspection is waiting for a result.'}</div>}
        </div>
      </section>

      <section className="admin-panel">
        <div className="panel-heading"><div><h2>Recorded results</h2></div></div>
        <div className="table-toolbar">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search equipment, inspector, findings…" aria-label="Search inspections" />
          <select value={outcome} onChange={(event) => setOutcome(event.target.value)} aria-label="Filter by result">
            {['All results', 'Passed', 'Conditional', 'Failed'].map((option) => <option key={option}>{option}</option>)}
          </select>
        </div>
        <div className="data-table">
          <table>
            <thead><tr><th>INSPECTED</th><th>EQUIPMENT</th>{isSuperAdmin && <th>DEPT</th>}<th>RESULT</th><th>INSPECTOR</th><th>NEXT</th><th>FOLLOW-UP</th><th></th></tr></thead>
            <tbody>{shown.map((row) => (
              <tr key={row.inspectionId}>
                <td>{formatDateTime(row.inspectedAt)}<br /><small>{row.inspectionType} · due {row.scheduledDate}</small></td>
                <td><strong>{row.equipmentName}</strong><br /><small>{row.assetCode}{row.location ? ` · ${row.location}` : ''}</small></td>
                {isSuperAdmin && <td>{row.departmentCode}</td>}
                <td><span className={`status-badge ${outcomeBadge[row.outcome] || 'maintenance'}`}>{row.outcome}</span>{row.conditionFound && <><br /><small>Condition: {row.conditionFound}</small></>}</td>
                <td>{row.inspector || '—'}</td>
                <td>{row.nextInspectionDate || '—'}</td>
                <td>{row.followUpRequestCode
                  ? <button className="table-action" onClick={() => go(`${basePath}/maintenance/${row.followUpRequestId}`)}>{row.followUpRequestCode}</button>
                  : '—'}</td>
                <td><button className="secondary-action" aria-expanded={openId === row.inspectionId} onClick={() => setOpenId(openId === row.inspectionId ? null : row.inspectionId)}>{openId === row.inspectionId ? 'Hide' : 'Details'}</button></td>
              </tr>
            ))}</tbody>
          </table>
          {!shown.length && <div className="empty-state">{loading ? 'Loading…' : 'No inspection results yet.'}</div>}
        </div>
      </section>

      {opened && (
        <section className="admin-panel" aria-label={`Inspection of ${opened.assetCode}`}>
          <div className="panel-heading"><div><h2>{opened.equipmentName} · {opened.assetCode}</h2><p>{opened.scheduleTitle || 'Inspection'} · {formatDateTime(opened.inspectedAt)} by {opened.inspector || 'unknown'}</p></div></div>
          <div className="detail-description"><span>Findings</span><p>{opened.findings || 'No issues found.'}</p></div>
          {opened.photoFileName && <div className="detail-description"><span>Photo</span><StoredPhoto fileName={opened.photoFileName} alt={`Inspection of ${opened.assetCode}`} /></div>}
        </section>
      )}
    </Layout>
  )
}

export default Inspections
