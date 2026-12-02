import SuperAdminLayout from './superAdminLayout.jsx'
<<<<<<< HEAD
import { initialDepartments, initialEquipment, initialTickets } from './adminData.jsx'
import { getAssetDepartment, readEquipment } from './assetData.js'
import { readDepartments } from './departmentData.js'

function hasDepreciationInputs(asset) {
  const hasCost = asset.cost !== '' && asset.cost != null
  const hasResidualValue = asset.residualValue !== '' && asset.residualValue != null
  const cost = Number(asset.cost)
  const usefulLife = Number(asset.usefulLifeYears)
  const residualValue = Number(asset.residualValue)
  return Boolean(
    isValidAcquisitionDate(asset.acquisitionDate)
    && hasCost && Number.isFinite(cost) && cost >= 0
    && Number.isFinite(usefulLife) && usefulLife > 0
    && hasResidualValue && Number.isFinite(residualValue) && residualValue >= 0
    && asset.depreciationMethod
  )
}

function isValidAcquisitionDate(value) {
  const date = String(value || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

function formatPeso(value) {
  if (value === '' || value == null || !Number.isFinite(Number(value))) return 'Not recorded'
  return `₱${Number(value).toLocaleString()}`
}

function getTicketDepartmentCode(ticket, assets, departments) {
  const departmentValue = String(ticket.departmentCode || ticket.department || '').trim()
  if (departmentValue) {
    const department = departments.find(({ code, name }) => (
      code.toLowerCase() === departmentValue.toLowerCase() || name.toLowerCase() === departmentValue.toLowerCase()
    ))
    return department?.code || departmentValue
  }
  const asset = assets.find((item) => item.id === ticket.assetId)
  return asset ? getAssetDepartment(asset, departments) || 'COTE' : 'COTE'
}

function DepreciationAssetTable({ assets, departments }) {
  return (
    <div className="data-table depreciation-data-table">
      <table>
        <thead><tr><th>ASSET ID</th><th>ASSET</th><th>DEPARTMENT</th><th>CATEGORY</th><th>ACQUISITION DATE</th><th>ORIGINAL COST</th><th>USEFUL LIFE</th><th>RESIDUAL VALUE</th><th>METHOD</th><th>CURRENT VALUE</th><th>ACCUM. DEPRECIATION</th><th>ANNUAL CHARGE</th><th>DATA STATUS</th></tr></thead>
        <tbody>
          {assets.length ? assets.map((asset) => {
            const inputsComplete = hasDepreciationInputs(asset)
            return (
              <tr key={asset.id}>
                <td>{asset.id}</td>
                <td>{asset.name}</td>
                <td>{getAssetDepartment(asset, departments) || 'Not assigned'}</td>
                <td>{asset.category || 'Not recorded'}</td>
                <td>{asset.acquisitionDate || 'Not recorded'}</td>
                <td>{formatPeso(asset.cost)}</td>
                <td>{Number(asset.usefulLifeYears) > 0 ? `${asset.usefulLifeYears} years` : 'Not recorded'}</td>
                <td>{formatPeso(asset.residualValue)}</td>
                <td>{asset.depreciationMethod || 'Not recorded'}</td>
                <td>Not calculated</td>
                <td>Not calculated</td>
                <td>Not calculated</td>
                <td><span className={`status-badge ${inputsComplete ? 'inspection' : 'maintenance'}`}>{inputsComplete ? 'Policy review' : 'Incomplete'}</span></td>
              </tr>
            )
          }) : <tr><td colSpan="13">No assets match these filters. Assets without acquisition dates are excluded from a selected year.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

const reportKinds = [
  ['inventory', 'Inventory & Condition Report', 'Asset inventory overview, availability summary and recorded asset detail'],
  ['maintenance', 'Maintenance Performance Report', 'Repair activity, workshop cost and reported completion'],
  ['financial', 'Financial & Retirement Analysis', 'Purchase cost, repair cost and retirement assessment'],
  ['depreciation', 'Depreciation Schedule', 'Asset-level costs, department and verified depreciation inputs'],
]

function Reports({ setPath }) {
  const [mode, setMode] = useState('home')
  const [report, setReport] = useState('inventory')
  const [period, setPeriod] = useState('FY 2026')
  const [category, setCategory] = useState('All recorded categories')
  const [department, setDepartment] = useState('All Departments')
  const [scheduleAssets] = useState(readEquipment)
  const [scheduleDepartments] = useState(readDepartments)
  const [scheduleDepartment, setScheduleDepartment] = useState('All Departments')
  const [scheduleCategory, setScheduleCategory] = useState('All recorded categories')
  const [scheduleYear, setScheduleYear] = useState('All years')
  const departmentEquipment = useMemo(() => initialEquipment.filter((item) => (
    department === 'All Departments' || getAssetDepartment(item) === department
  )), [department])
  const totalCost = departmentEquipment.reduce((sum, item) => sum + Number(item.cost || 0), 0)
  const shown = useMemo(() => departmentEquipment.filter((item) => (
    category === 'All recorded categories' || item.category === category
  )), [category, departmentEquipment])
  const depreciationCategories = [...new Set(scheduleAssets.map((asset) => asset.category).filter(Boolean))]
  const scheduledAssets = useMemo(() => scheduleAssets.filter((asset) => {
    if (scheduleDepartment !== 'All Departments' && getAssetDepartment(asset, scheduleDepartments) !== scheduleDepartment) return false
    if (scheduleCategory !== 'All recorded categories' && asset.category !== scheduleCategory) return false
    if (scheduleYear === 'All years') return true
    const acquisitionDate = String(asset.acquisitionDate || '')
    if (!isValidAcquisitionDate(acquisitionDate)) return false
    const acquisitionYear = Number(acquisitionDate.slice(0, 4))
    return Number.isInteger(acquisitionYear) && acquisitionYear <= Number(scheduleYear)
  }), [scheduleAssets, scheduleDepartments, scheduleDepartment, scheduleCategory, scheduleYear])
  const exportDepartment = report === 'depreciation' ? scheduleDepartment : department
  const exportAssets = useMemo(() => initialEquipment.filter((asset) => (
    exportDepartment === 'All Departments' || getAssetDepartment(asset, scheduleDepartments) === exportDepartment
  )).slice(0, 5), [exportDepartment, scheduleDepartments])
  const recordedOriginalCost = scheduledAssets.reduce((total, asset) => {
    if (asset.cost === '' || asset.cost == null) return total
    const cost = Number(asset.cost)
    return Number.isFinite(cost) && cost >= 0 ? total + cost : total
  }, 0)
  const incompleteDepreciationInputs = scheduledAssets.filter((asset) => !hasDepreciationInputs(asset)).length
  const selected = reportKinds.find(([id]) => id === report)

  const openReport = (id) => {
    setReport(id)
    setMode('detail')
  }

  return (
    <SuperAdminLayout setPath={setPath} active="reports" title={mode === 'home' ? 'Reports & Analytics' : mode === 'export' ? 'Export PDF' : selected?.[1] || 'Report'}>
      {mode === 'home' && (
        <>
          <div className="page-toolbar"><div><h2>Financial &amp; Retirement Analysis</h2><p>Reports &amp; Analytics / Financial &amp; Retirement</p></div><button className="primary-action" onClick={() => setMode('export')}>Export PDF</button></div>
          <div className="report-summary"><article><span>Total Purchase Cost</span><strong>₱{totalCost.toLocaleString()}</strong><small>Recorded asset purchase amounts</small></article><article><span>Cumulative Repair Cost</span><strong>₱52,500</strong><small>Repair amount; source incomplete</small></article><article><span>Weighted Repair Ratio</span><strong>54.12%</strong><small>Subject to review</small></article><article><span>Recommended for Retirement</span><strong>2 assets</strong><small>Assessment recommended</small></article></div>
          <section className="admin-panel">
            <div className="report-filter"><label>REPORTING PERIOD<select value={period} onChange={(event) => setPeriod(event.target.value)}><option>FY 2026</option><option>FY 2025</option><option>Academic Year 2026</option></select></label><label>DEPARTMENT<select value={department} onChange={(event) => setDepartment(event.target.value)}><option>All Departments</option>{initialDepartments.map(({ code, name }) => <option key={code} value={code}>{code} — {name}</option>)}</select></label><label>DECISION FILTER<select><option>All assets</option><option>Above 50% repair threshold</option></select></label><span className="form-note">Reporting period: {period} · Department: {department} · Repair and retirement figures are not department-linked in the source data.</span></div>
            <section className="admin-panel nested-panel"><div className="panel-heading"><div><h2>Asset-level financial decisions</h2><p>Repair ratio and recommendation are not a completed disposal or replacement approval.</p></div></div><div className="data-table"><table><thead><tr><th>ASSET / ASSET ID</th><th>DEPARTMENT</th><th>PURCHASE</th><th>CUM. REPAIRS</th><th>RATIO</th><th>RECOMMENDATION</th></tr></thead><tbody><tr><td>CTU-001-014 · Dell OptiPlex PC #14</td><td>COTE</td><td>₱45,000</td><td>₱24,500</td><td>54.44%</td><td><span className="status-badge inspection">Flag for Review</span></td></tr><tr><td>CTU-001-008 · Carrier AC Unit 301</td><td>COTE</td><td>₱52,000</td><td>₱28,000</td><td>53.85%</td><td><span className="status-badge inspection">Flag for Review</span></td></tr></tbody></table></div></section>
          </section>
          <div className="report-cards">{reportKinds.map(([id, title, description]) => <button className="report-card-link" key={id} onClick={() => openReport(id)}><strong>{title}</strong><span>{description}</span><b>View Report →</b></button>)}</div>
        </>
      )}

      {mode === 'detail' && report === 'inventory' && (
        <section className="admin-panel">
          <div className="page-toolbar"><div><h2>Inventory &amp; Condition Report</h2><p>Asset Inventory / {shown.length} records · Availability summary and recorded asset detail</p></div><div className="action-row"><button className="secondary-action" onClick={() => setMode('home')}>Back to Reports</button><button className="primary-action" onClick={() => setMode('export')}>Export PDF</button></div></div>
          <div className="report-filter"><label>SOURCE SCOPE<select><option>Asset Inventory / {shown.length} records</option></select></label><label>DEPARTMENT<select value={department} onChange={(event) => setDepartment(event.target.value)}><option>All Departments</option>{initialDepartments.map(({ code, name }) => <option key={code} value={code}>{code} — {name}</option>)}</select></label><label>PERIOD<select><option>Source snapshot - date not recorded</option></select></label><label>CATEGORY<select value={category} onChange={(event) => setCategory(event.target.value)}><option>All recorded categories</option>{[...new Set(initialEquipment.map((item) => item.category))].map((item) => <option key={item}>{item}</option>)}</select></label><label>STATUS<select><option>All statuses</option></select></label></div>
          <div className="report-summary"><article><span>Assets in this view</span><strong>{shown.length}</strong><small>Count of inventory records</small></article><article><span>Available</span><strong>{shown.filter((item) => item.status === 'Available').length}</strong><small>Source summary: ready for use</small></article><article><span>Under maintenance</span><strong>{shown.filter((item) => item.status === 'Under Maintenance').length}</strong><small>Source summary: servicing</small></article><article><span>Out of service</span><strong>{shown.filter((item) => item.status === 'Out of Service').length}</strong><small>None recorded</small></article></div>
          <section className="admin-panel nested-panel"><div className="panel-heading"><div><h2>Asset register</h2><p>{shown.length} records shown · asset-level values available for this report</p></div></div><div className="data-table"><table><thead><tr><th>ASSET ID</th><th>ASSET NAME</th><th>CATEGORY</th><th>ADDED ASSET DATE</th><th>STATUS</th><th>WARRANTY EXPIRY</th></tr></thead><tbody>{shown.length ? shown.map((asset) => <tr key={asset.id}><td>{asset.id}</td><td>{asset.name}</td><td>{asset.category}</td><td>{asset.date}</td><td><span className={`status-badge ${asset.status === 'Available' ? 'available' : 'maintenance'}`}>{asset.status}</span></td><td>{asset.warrantyExpiry || 'Not recorded'}</td></tr>) : <tr><td colSpan="6">No assets match the selected department and category.</td></tr>}</tbody></table></div></section>
          <p className="form-note">Data completeness: location records exist for {initialEquipment.length} items. Warranty availability does not establish a current warranty status.</p>
        </section>
      )}

      {mode === 'detail' && report === 'maintenance' && (
        <section className="admin-panel">
          <div className="page-toolbar"><div><h2>Maintenance Performance Report</h2><p>Maintenance / Workshop log / Performance summary</p></div><div className="action-row"><button className="secondary-action" onClick={() => setMode('home')}>Back to Reports</button><button className="primary-action" onClick={() => setMode('export')}>Export PDF</button></div></div>
          <div className="report-summary"><article><span>Work orders</span><strong>{initialTickets.length}</strong></article><article><span>Completed</span><strong>{initialTickets.filter((item) => item.status === 'Completed').length}</strong></article><article><span>Under repair</span><strong>{initialTickets.filter((item) => item.status === 'Assigned').length}</strong></article><article><span>Recorded cost</span><strong>₱1,815</strong></article></div>
          <div className="info-callout">Completion dates and technician costs were not provided for all work orders. Turnaround and SLA metrics cannot be inferred.</div>
          <div className="data-table"><table><thead><tr><th>WORK ORDER</th><th>ASSET</th><th>DEPARTMENT</th><th>ISSUE</th><th>TECHNICIAN</th><th>COST</th><th>STATUS</th></tr></thead><tbody>{initialTickets.map((ticket) => <tr key={ticket.id}><td>{ticket.id}</td><td>{ticket.asset}</td><td>{getTicketDepartmentCode(ticket, scheduleAssets, scheduleDepartments)}</td><td>{ticket.issue}</td><td>{ticket.technician}</td><td>Not recorded</td><td>{ticket.status}</td></tr>)}</tbody></table></div>
        </section>
      )}

      {mode === 'detail' && report === 'financial' && (
        <section className="admin-panel"><div className="page-toolbar"><div><h2>Financial &amp; Retirement Analysis</h2><p>{period} · Financial review of registered assets</p></div><button className="primary-action" onClick={() => setMode('export')}>Export PDF</button></div><div className="report-summary"><article><span>Total Purchase Cost</span><strong>₱{totalCost.toLocaleString()}</strong></article><article><span>Cumulative Repair Cost</span><strong>₱52,500</strong></article><article><span>Weighted Repair Ratio</span><strong>54.12%</strong></article><article><span>Retirement Recommendations</span><strong>2</strong></article></div><div className="info-callout">Recommendation is not a completed disposal or replacement approval. Final decisions require an authorized review.</div><div className="data-table"><table><thead><tr><th>ASSET / ASSET ID</th><th>DEPARTMENT</th><th>PURCHASE COST</th><th>CUM. REPAIRS</th><th>RATIO</th><th>RECOMMENDATION</th></tr></thead><tbody><tr><td>CTU-001-014 · Dell OptiPlex PC #14</td><td>COTE</td><td>₱45,000</td><td>₱24,500</td><td>54.44%</td><td>Assessment recommended</td></tr><tr><td>CTU-001-008 · Carrier AC Unit 301</td><td>COTE</td><td>₱52,000</td><td>₱28,000</td><td>53.85%</td><td>Assessment recommended</td></tr></tbody></table></div><button className="secondary-action" onClick={() => setMode('home')}>Back to Reports</button></section>
      )}

      {mode === 'detail' && report === 'depreciation' && (
        <section className="admin-panel depreciation-schedule">
          <div className="page-toolbar">
            <div><h2>Depreciation Schedule</h2><p>Asset-level schedule · inventory values are not yet finance-verified</p></div>
            <div className="action-row">
              <button className="secondary-action" onClick={() => setMode('home')}>Back to Reports</button>
              <button className="primary-action" onClick={() => setMode('export')}>Export PDF</button>
            </div>
          </div>
          <div className="report-filter">
            <label>DEPARTMENT
              <select value={scheduleDepartment} onChange={(event) => setScheduleDepartment(event.target.value)}>
                <option>All Departments</option>
                {scheduleDepartments.map(({ code, name }) => <option key={code} value={code}>{code} — {name}</option>)}
              </select>
            </label>
            <label>CATEGORY
              <select value={scheduleCategory} onChange={(event) => setScheduleCategory(event.target.value)}>
                <option>All recorded categories</option>
                {depreciationCategories.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>AS OF YEAR-END
              <select value={scheduleYear} onChange={(event) => setScheduleYear(event.target.value)}>
                <option value="All years">All years</option>
                <option value="2026">Dec 31, 2026</option>
                <option value="2025">Dec 31, 2025</option>
              </select>
            </label>
            <span className="form-note">{incompleteDepreciationInputs} of {scheduledAssets.length} assets have incomplete depreciation inputs. A selected year-end shows only assets with a recorded acquisition date on or before that date.</span>
          </div>
          <div className="report-summary">
            <article><span>Assets in View</span><strong>{scheduledAssets.length}</strong><small>Based on selected filters</small></article>
            <article><span>Recorded Original Cost</span><strong>{formatPeso(recordedOriginalCost)}</strong><small>Inventory cost total in this view</small></article>
            <article><span>Depreciation Outputs</span><strong>Not calculated</strong><small>Requires approved finance policy</small></article>
          </div>
          <DepreciationAssetTable assets={scheduledAssets} departments={scheduleDepartments} />
          <div className="info-callout">Depreciation values are not calculated. Finance must confirm the accounting method and reporting conventions; verify inventory amounts and department assignments before using this schedule for financial decisions.</div>
        </section>
      )}

      {mode === 'export' && (
        <section className="admin-panel">
          <div className="page-toolbar"><div><h2>Export PDF</h2><p>Reports &amp; Analytics / Read-only financial and completed audit reports</p></div><button className="secondary-action" onClick={() => setMode(report === 'inventory' ? 'home' : 'detail')}>← Back</button></div>
          <div className="report-filter export-report-filter"><label>REPORT TYPE<select value={report} onChange={(event) => setReport(event.target.value)}>{reportKinds.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label><label>REPORTING PERIOD<select value={period} onChange={(event) => setPeriod(event.target.value)}><option>FY 2026</option><option>FY 2025</option></select></label><label>DEPARTMENT<select value={exportDepartment} onChange={(event) => report === 'depreciation' ? setScheduleDepartment(event.target.value) : setDepartment(event.target.value)}><option value="All Departments">All Departments</option>{scheduleDepartments.map(({ code, name }) => <option key={code} value={code}>{code} — {name}</option>)}</select></label><label>SCOPE<select><option>All registered assets</option><option>Available assets</option></select></label><label>FORMAT<select><option>PDF</option><option>Print</option></select></label></div>
          <div className="export-options"><label className="check-row"><input type="checkbox" defaultChecked /> Asset rows</label><label className="check-row"><input type="checkbox" defaultChecked /> Totals</label><label className="check-row"><input type="checkbox" defaultChecked /> Retirement notes</label><label className="check-row"><input type="checkbox" defaultChecked /> Source summary</label><button className="primary-action" onClick={() => window.print()}>Export PDF</button></div>
          <section className="admin-panel nested-panel">
            <div className="panel-heading">
              <div>
                <h2>{reportKinds.find(([id]) => id === report)?.[1]} preview</h2>
                <p>{report === 'depreciation' ? `Department: ${scheduleDepartment} · Category: ${scheduleCategory} · As of: ${scheduleYear}` : `${period} · Department: ${department} · Report preview`}</p>
              </div>
            </div>
            {report === 'depreciation'
              ? <DepreciationAssetTable assets={scheduledAssets} departments={scheduleDepartments} />
              : <div className="data-table"><table><thead><tr><th>ASSET</th><th>PURCHASE COST</th><th>REPAIR COST</th><th>RATIO / STATUS</th></tr></thead><tbody>{exportAssets.length ? exportAssets.map((asset) => <tr key={asset.id}><td>{asset.id} · {asset.name}</td><td>₱{Number(asset.cost).toLocaleString()}</td><td>Not recorded</td><td>{asset.status}</td></tr>) : <tr><td colSpan="4">No assets match the selected department.</td></tr>}</tbody></table></div>}
          </section>
        </section>
      )}
    </SuperAdminLayout>
  )
=======
import SharedReports from '../shared/reports/Reports.jsx'

function Reports({ setPath }) {
  return <SharedReports Layout={SuperAdminLayout} setPath={setPath} />
>>>>>>> 1af88a7cee7ac1b835cdda0fc03ee6c8e77af45e
}

export default Reports
