import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { downloadReportPdf } from '../../../utils/reportPdf.js'
import { toCsv } from '../../../utils/csv.js'
import { formatDate, formatPeso, localToday } from '../equipment/equipmentForm.js'
import { readSignedInUser } from '../users/userHelpers.js'
import { loadSettings } from '../systemSettings.js'
import { averageTurnaroundDays, depreciation, groupBy, repairRatioThreshold, retirementReasons } from './reportMath.js'

const tabs = [
  ['inventory', 'Inventory & Condition'],
  ['maintenance', 'Maintenance Performance'],
  ['financial', 'Financial & Retirement'],
  ['depreciation', 'Depreciation'],
]

const sum = (rows, valueOf) => rows.reduce((total, row) => total + Number(valueOf(row) || 0), 0)
const percent = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—')
const localDate = (utc) => (utc ? new Date(utc).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '—')

/**
 * Builds one report from the database rows: summary cards, a breakdown table, and the detail table.
 * The breakdown is per department when the SuperAdmin views all departments, otherwise per category / issue.
 */
function buildReport(kind, data, perDepartment, asOf, threshold) {
  const { assets, requests } = data
  const groupKey = (fallback) => (row) => (perDepartment ? row.departmentCode : row[fallback])
  const groupLabel = (fallback) => (perDepartment ? 'DEPARTMENT' : fallback)
  const dept = (row) => (perDepartment ? [row.departmentCode] : [])
  const deptHeader = perDepartment ? ['DEPARTMENT'] : []

  if (kind === 'inventory') {
    const count = (status) => assets.filter((asset) => asset.availabilityStatus === status).length
    return {
      basis: 'Current snapshot of active (not archived) equipment. The date range does not apply.',
      summary: [
        ['Total equipment', assets.length, `${formatPeso(sum(assets, (asset) => asset.acquisitionCost))} acquisition value`],
        ['Available', count('Available'), `${percent(count('Available'), assets.length)} ready for use`],
        ['Under maintenance', count('Under Maintenance'), 'Being repaired now'],
        ['Out of service', count('Out of Service'), `${count('Retired')} retired`],
      ],
      breakdown: {
        headers: [groupLabel('CATEGORY'), 'EQUIPMENT', 'AVAILABLE', 'UNDER MAINTENANCE', 'OUT OF SERVICE', 'ACQUISITION VALUE'],
        rows: groupBy(assets, groupKey('category'), (items) => items).map(([key, items]) => [
          key, items.length,
          items.filter((asset) => asset.availabilityStatus === 'Available').length,
          items.filter((asset) => asset.availabilityStatus === 'Under Maintenance').length,
          items.filter((asset) => asset.availabilityStatus === 'Out of Service').length,
          formatPeso(sum(items, (asset) => asset.acquisitionCost)),
        ]),
      },
      table: {
        title: 'Equipment register',
        headers: ['EQUIPMENT CODE', 'NAME', ...deptHeader, 'CATEGORY', 'CONDITION', 'STATUS', 'ACQUIRED', 'COST', 'WARRANTY UNTIL'],
        rows: assets.map((asset) => [asset.assetCode, asset.equipmentName, ...dept(asset), asset.category, asset.condition, asset.availabilityStatus, formatDate(asset.assetDate), formatPeso(asset.acquisitionCost), asset.warrantyExpiry ? formatDate(asset.warrantyExpiry) : '—']),
      },
    }
  }

  if (kind === 'maintenance') {
    const closed = requests.filter((request) => ['Completed', 'Unserviceable'].includes(request.requestStatus))
    const open = requests.filter((request) => !['Completed', 'Unserviceable', 'Cancelled'].includes(request.requestStatus))
    const turnaround = averageTurnaroundDays(closed)
    return {
      basis: 'Requests submitted within the date range. Costs count only approved (closed) repairs.',
      summary: [
        ['Requests submitted', requests.length, `${open.length} still open`],
        ['Closed', closed.length, `${closed.filter((request) => request.requestStatus === 'Unserviceable').length} found unserviceable`],
        ['Average turnaround', turnaround === null ? '—' : `${turnaround} days`, 'Submitted to closed'],
        ['Repair cost', formatPeso(sum(closed, (request) => request.repairCost)), 'Approved repairs in range'],
      ],
      breakdown: {
        headers: [groupLabel('ISSUE'), 'REQUESTS', 'CLOSED', 'OPEN', 'AVG. TURNAROUND', 'REPAIR COST'],
        rows: groupBy(requests, groupKey('issueCategory'), (items) => items).map(([key, items]) => {
          const itemsClosed = items.filter((request) => ['Completed', 'Unserviceable'].includes(request.requestStatus))
          const days = averageTurnaroundDays(itemsClosed)
          return [key, items.length, itemsClosed.length, items.filter((request) => !['Completed', 'Unserviceable', 'Cancelled'].includes(request.requestStatus)).length, days === null ? '—' : `${days} days`, formatPeso(sum(itemsClosed, (request) => request.repairCost))]
        }),
      },
      table: {
        title: 'Maintenance requests',
        headers: ['REQUEST', 'EQUIPMENT', ...deptHeader, 'ISSUE', 'SEVERITY', 'TECHNICIAN', 'SUBMITTED', 'CLOSED', 'COST', 'STATUS'],
        rows: requests.map((request) => [request.requestCode, `${request.assetCode} · ${request.equipmentName}`, ...dept(request), request.issueCategory, request.severity, request.technician || '—', localDate(request.submittedAt), localDate(request.closedAt), request.repairCost ? formatPeso(request.repairCost) : '—', request.requestStatus]),
      },
    }
  }

  if (kind === 'financial') {
    const rated = assets
      .map((asset) => ({ ...asset, ratio: asset.acquisitionCost > 0 ? asset.repairCost / asset.acquisitionCost : 0, reasons: retirementReasons(asset, asOf, threshold) }))
      .sort((a, b) => b.reasons.length - a.reasons.length || b.ratio - a.ratio)
    const flagged = rated.filter((asset) => asset.reasons.length)
    const purchase = sum(assets, (asset) => asset.acquisitionCost)
    const repairs = sum(assets, (asset) => asset.repairCost)
    return {
      basis: `Lifetime repair cost against purchase cost. Equipment is flagged when repairs reach ${Math.round(threshold * 100)}% of its cost, it is past its useful life, or it is unserviceable. A flag recommends an assessment; it is not a disposal decision.`,
      summary: [
        ['Purchase cost', formatPeso(purchase), `${assets.length} active equipment`],
        ['Lifetime repair cost', formatPeso(repairs), 'Approved repairs only'],
        ['Repair-to-cost ratio', percent(repairs, purchase), 'All equipment combined'],
        ['Flagged for assessment', flagged.length, 'See recommendations below'],
      ],
      breakdown: {
        headers: [groupLabel('CATEGORY'), 'EQUIPMENT', 'PURCHASE COST', 'REPAIR COST', 'RATIO', 'FLAGGED'],
        rows: groupBy(rated, groupKey('category'), (items) => items).map(([key, items]) => {
          const itemsPurchase = sum(items, (asset) => asset.acquisitionCost)
          const itemsRepairs = sum(items, (asset) => asset.repairCost)
          return [key, items.length, formatPeso(itemsPurchase), formatPeso(itemsRepairs), percent(itemsRepairs, itemsPurchase), items.filter((asset) => asset.reasons.length).length]
        }),
      },
      table: {
        title: 'Per-equipment analysis',
        headers: ['EQUIPMENT CODE', 'NAME', ...deptHeader, 'PURCHASE COST', 'REPAIR COST', 'REPAIRS', 'RATIO', 'RECOMMENDATION'],
        rows: rated.map((asset) => [asset.assetCode, asset.equipmentName, ...dept(asset), formatPeso(asset.acquisitionCost), formatPeso(asset.repairCost), asset.repairCount, percent(asset.repairCost, asset.acquisitionCost), asset.reasons.length ? `Assess for retirement: ${asset.reasons.join('; ')}` : 'Keep in service']),
      },
    }
  }

  const rows = assets.map((asset) => ({ ...asset, value: depreciation(asset, asOf) }))
  const computed = rows.filter((asset) => asset.value)
  return {
    basis: `Straight-line, as of ${formatDate(asOf)} (the end date): (cost − residual value) ÷ useful life, by whole months. Equipment without a useful life cannot be depreciated; add it in Asset Inventory.`,
    summary: [
      ['Original cost', formatPeso(sum(computed, (asset) => asset.acquisitionCost)), `${computed.length} equipment calculated`],
      ['Accumulated depreciation', formatPeso(sum(computed, (asset) => asset.value.accumulated)), `As of ${formatDate(asOf)}`],
      ['Book value', formatPeso(sum(computed, (asset) => asset.value.bookValue)), `${computed.filter((asset) => asset.value.fullyDepreciated).length} fully depreciated`],
      ['Missing useful life', rows.length - computed.length, 'Not included in totals'],
    ],
    breakdown: {
      headers: [groupLabel('CATEGORY'), 'EQUIPMENT', 'ORIGINAL COST', 'ANNUAL CHARGE', 'ACCUMULATED', 'BOOK VALUE'],
      rows: groupBy(computed, groupKey('category'), (items) => items).map(([key, items]) => [key, items.length, formatPeso(sum(items, (asset) => asset.acquisitionCost)), formatPeso(sum(items, (asset) => asset.value.annual)), formatPeso(sum(items, (asset) => asset.value.accumulated)), formatPeso(sum(items, (asset) => asset.value.bookValue))]),
    },
    table: {
      title: 'Depreciation schedule',
      headers: ['EQUIPMENT CODE', 'NAME', ...deptHeader, 'ACQUIRED', 'COST', 'USEFUL LIFE', 'RESIDUAL', 'ANNUAL CHARGE', 'ACCUMULATED', 'BOOK VALUE'],
      rows: rows.map((asset) => [asset.assetCode, asset.equipmentName, ...dept(asset), formatDate(asset.assetDate), formatPeso(asset.acquisitionCost), asset.usefulLifeYears ? `${asset.usefulLifeYears} yrs` : 'Not set', formatPeso(asset.residualValue ?? 0), ...(asset.value ? [formatPeso(asset.value.annual), formatPeso(asset.value.accumulated), formatPeso(asset.value.bookValue)] : ['—', '—', '—'])]),
    },
  }
}

function Table({ headers, rows, empty }) {
  return (
    <div className="data-table">
      <table>
        <thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cellIndex === 0 ? <strong>{cell}</strong> : cell}</td>)}</tr>)
            : <tr><td colSpan={headers.length}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

/** Reports & Analytics for Administrators (own department) and the SuperAdmin (all departments or one). */
function Reports({ Layout, setPath }) {
  const isSuperAdmin = readSignedInUser()?.role === 'SuperAdmin'
  const today = localToday()
  const [tab, setTab] = useState('inventory')
  const [departmentId, setDepartmentId] = useState('')
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`)
  const [to, setTo] = useState(today)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [threshold, setThreshold] = useState(repairRatioThreshold)

  useEffect(() => {
    let cancelled = false
    loadSettings().then((settings) => { if (!cancelled) setThreshold(settings.repairRatioPercent / 100) }).catch(() => {})
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!from || !to) return undefined
    let cancelled = false
    const query = new URLSearchParams({ from, to, ...(departmentId && { departmentId }) })
    apiFetch(`/reports?${query}`)
      .then((result) => { if (!cancelled) { setData(result); setError('') } })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
    return () => { cancelled = true }
  }, [from, to, departmentId])

  const scopeName = isSuperAdmin
    ? (data?.departments.find((department) => String(department.departmentId) === departmentId)?.code || 'All departments')
    : (data?.departments[0]?.code || 'Your department')
  const perDepartment = isSuperAdmin && !departmentId
  const report = useMemo(() => (data ? buildReport(tab, data, perDepartment, to, threshold) : null), [data, tab, perDepartment, to, threshold])
  const tabName = tabs.find(([id]) => id === tab)[1]
  const fileBase = `CEMS-${tabName.replace(/\W+/g, '-')}-${scopeName.replace(/\W+/g, '-')}-${to}`
  const periodText = `${formatDate(from)} – ${formatDate(to)}`

  const downloadCsv = () => {
    const url = URL.createObjectURL(new Blob([`\uFEFF${toCsv(report.table.headers, report.table.rows)}`], { type: 'text/csv;charset=utf-8' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: `${fileBase}.csv` })
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const exportPdf = () => {
    // Same scope, summary, breakdown and detail rows as before, laid out as real tables.
    downloadReportPdf(`${fileBase}.pdf`, {
      title: `${tabName} Report`,
      subtitle: `${scopeName}  |  ${periodText}`,
      meta: [
        ['Department', scopeName],
        ['Period', periodText],
        ['Generated', new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })],
      ],
      preparedBy: readSignedInUser()?.name || '',
      note: report.basis,
      summary: report.summary.map(([label, value, caption]) => [label, String(value), caption]),
      tables: [
        { title: `By ${report.breakdown.headers[0].toLowerCase()}`, ...report.breakdown, empty: 'Nothing to summarize yet.' },
        { title: report.table.title, caption: `${report.table.rows.length} rows`, ...report.table, empty: tab === 'maintenance' ? 'No maintenance requests in this date range.' : 'No active equipment yet.' },
      ],
    })
  }

  return (
    <Layout
      setPath={setPath}
      active="reports"
      title="Reports & Analytics"
      subtitle={isSuperAdmin ? 'Campus-wide reports; filter to one department to compare' : `Reports for ${scopeName}`}
      actions={report && (
        <>
          <button className="secondary-action" onClick={downloadCsv}>Download CSV</button>
          <button className="primary-action" onClick={exportPdf}>Export PDF</button>
        </>
      )}
    >
      <section className="admin-panel">
        <div className="report-filter">
          {isSuperAdmin && (
            <label>DEPARTMENT
              <select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
                <option value="">All departments</option>
                {data?.departments.map((department) => <option key={department.departmentId} value={department.departmentId}>{department.code} — {department.name}</option>)}
              </select>
            </label>
          )}
          <label>FROM<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
          <label>TO<input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} /></label>
        </div>
        <div className="status-tabs" role="tablist" aria-label="Report type">
          {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}
        </div>
      </section>

      {error && <p className="save-error" role="alert">{error}</p>}
      {!report && !error && <section className="admin-panel"><p className="form-note" role="status">Loading report…</p></section>}

      {report && (
        <>
          <div className="report-summary">
            {report.summary.map(([label, value, caption]) => <article key={label}><span>{label}</span><strong>{value}</strong><small>{caption}</small></article>)}
          </div>
          <p className="form-note">{report.basis}</p>
          <section className="admin-panel">
            <div className="panel-heading"><div><h2>By {report.breakdown.headers[0].toLowerCase()}</h2><p>{scopeName} · {tab === 'maintenance' ? periodText : tab === 'depreciation' ? `As of ${formatDate(to)}` : 'Current'}</p></div></div>
            <Table {...report.breakdown} empty="Nothing to summarize yet." />
          </section>
          <section className="admin-panel">
            <div className="panel-heading"><div><h2>{report.table.title}</h2><p>{report.table.rows.length} rows</p></div></div>
            <Table {...report.table} empty={tab === 'maintenance' ? 'No maintenance requests in this date range.' : 'No active equipment yet.'} />
          </section>
        </>
      )}
    </Layout>
  )
}

export default Reports
