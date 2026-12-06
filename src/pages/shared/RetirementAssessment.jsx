import { useEffect, useState } from 'react'
import { defaultSettings, loadSettings } from './systemSettings.js'
import { apiFetch } from '../../api/client.js'
import { formatDate, formatPeso } from './equipment/equipmentForm.js'
import { formatDateTime, readSignedInUser } from './users/userHelpers.js'

const tabNames = ['To assess', 'Awaiting approval', 'Decided']
const decisionBadge = { Review: 'maintenance', Keep: 'available', 'Approve Retirement': 'user-inactive' }
const decisionLabel = { Review: 'Awaiting approval', Keep: 'Keep in service', 'Approve Retirement': 'Retired' }
const ratioText = (repair, cost) => (cost > 0 ? `${Math.round((repair / cost) * 100)}%` : '—')

/**
 * Retirement assessments.
 * Administrator: assesses assets in their department → Keep, or propose retirement.
 * SuperAdmin: sees every department; approves (asset becomes Retired) or rejects proposals.
 */
function RetirementAssessment({ Layout, setPath }) {
  const isSuperAdmin = readSignedInUser()?.role === 'SuperAdmin'
  const [data, setData] = useState({ assessments: [], candidates: [] })
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState(isSuperAdmin ? 'Awaiting approval' : 'To assess')
  const [showAll, setShowAll] = useState(false)
  const [department, setDepartment] = useState('All departments')
  const [dialog, setDialog] = useState(null) // { kind: 'assess', asset } | { kind: 'decide', assessment }
  const [decision, setDecision] = useState('Retire')
  const [note, setNote] = useState('')
  const [thresholdPercent, setThresholdPercent] = useState(defaultSettings.repairRatioPercent)
  useEffect(() => {
    let cancelled = false
    loadSettings().then((settings) => { if (!cancelled) setThresholdPercent(settings.repairRatioPercent) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = () => apiFetch('/retirement').then(setData)

  useEffect(() => {
    let cancelled = false
    apiFetch('/retirement')
      .then((result) => { if (!cancelled) setData(result) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const inDepartment = (row) => department === 'All departments' || row.departmentCode === department
  const departments = [...new Set([...data.candidates, ...data.assessments].map((row) => row.departmentCode))].sort()
  const candidates = data.candidates.filter((asset) => inDepartment(asset) && (showAll || asset.reasons.length))
  const awaiting = data.assessments.filter((row) => row.decisionStatus === 'Review' && inDepartment(row))
  const decided = data.assessments.filter((row) => row.decisionStatus !== 'Review' && inDepartment(row))
  const counts = { 'To assess': data.candidates.filter((asset) => inDepartment(asset) && asset.reasons.length).length, 'Awaiting approval': awaiting.length, Decided: decided.length }

  const openDialog = (next) => {
    setDialog(next)
    setDecision(next.kind === 'assess' && !next.asset.reasons.length ? 'Keep' : 'Retire')
    setNote('')
    setError('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (dialog.kind === 'assess') {
        await apiFetch('/retirement', { method: 'POST', body: { equipmentId: dialog.asset.equipmentId, decision, notes: note } })
        setNotice(decision === 'Keep' ? `${dialog.asset.assetCode} assessed: keep in service.` : `${dialog.asset.assetCode} sent to the SuperAdmin for approval.`)
      } else {
        await apiFetch(`/retirement/${dialog.assessment.assessmentId}/decide`, { method: 'POST', body: { approve: decision === 'Retire', note } })
        setNotice(decision === 'Retire' ? `${dialog.assessment.assetCode} is now Retired.` : `Proposal rejected; ${dialog.assessment.assetCode} stays in service.`)
      }
      setDialog(null)
      await load()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setBusy(false)
    }
  }

  const subject = dialog && (dialog.kind === 'assess' ? dialog.asset : dialog.assessment)

  return (
    <Layout
      setPath={setPath}
      active="retirement"
      title="Retirement Assessment"
      subtitle={isSuperAdmin ? 'Approve or reject retirement proposals from every department' : 'Decide whether flagged equipment stays in service or is retired'}
    >
      {notice && <p className="save-message" role="status">{notice}</p>}
      {error && !dialog && <p className="save-error" role="alert">{error}</p>}

      <section className="admin-panel">
        <div className="maintenance-toolbar">
          <div className="status-tabs" role="tablist" aria-label="Assessment stage">
            {tabNames.map((name) => (
              <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}>{name} ({counts[name]})</button>
            ))}
          </div>
        </div>
        <div className="table-toolbar">
          {isSuperAdmin && (
            <select value={department} onChange={(event) => setDepartment(event.target.value)} aria-label="Filter by department">
              <option>All departments</option>
              {departments.map((code) => <option key={code}>{code}</option>)}
            </select>
          )}
          {tab === 'To assess' && (
            <label className="check-row"><input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} /> Show equipment that is not flagged</label>
          )}
        </div>

        {tab === 'To assess' && (
          <div className="data-table">
            <table>
              <thead><tr><th>EQUIPMENT</th>{isSuperAdmin && <th>DEPT</th>}<th>ACQUIRED</th><th>PURCHASE COST</th><th>REPAIR COST</th><th>RATIO</th><th>WHY FLAGGED</th><th></th></tr></thead>
              <tbody>{candidates.map((asset) => (
                <tr key={asset.equipmentId}>
                  <td><strong>{asset.equipmentName}</strong><br /><small>{asset.assetCode} · {asset.availabilityStatus}</small></td>
                  {isSuperAdmin && <td>{asset.departmentCode}</td>}
                  <td>{formatDate(asset.assetDate)}<br /><small>{asset.usefulLifeYears ? `${asset.usefulLifeYears}-year life` : 'Useful life not set'}</small></td>
                  <td>{formatPeso(asset.acquisitionCost)}</td>
                  <td>{formatPeso(asset.repairCost)}</td>
                  <td>{ratioText(asset.repairCost, asset.acquisitionCost)}</td>
                  <td>{asset.reasons.length ? asset.reasons.join('; ') : <small>Not flagged</small>}</td>
                  <td>
                    {asset.inReview ? <span className="status-badge maintenance">Awaiting approval</span>
                      : !isSuperAdmin && <button className="primary-action" onClick={() => openDialog({ kind: 'assess', asset })}>Assess</button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
            {!candidates.length && <div className="empty-state">{loading ? 'Loading…' : `No flagged equipment. Equipment is flagged when repairs reach ${thresholdPercent}% of their cost, they pass their useful life, or they are unserviceable.`}</div>}
          </div>
        )}

        {tab !== 'To assess' && (
          <div className="data-table">
            <table>
              <thead><tr><th>EQUIPMENT</th>{isSuperAdmin && <th>DEPT</th>}<th>ASSESSED</th><th>PURCHASE / REPAIRS</th><th>CRITERIA MET</th><th>NOTES</th><th>DECISION</th>{isSuperAdmin && tab === 'Awaiting approval' && <th></th>}</tr></thead>
              <tbody>{(tab === 'Awaiting approval' ? awaiting : decided).map((row) => (
                <tr key={row.assessmentId}>
                  <td><strong>{row.equipmentName}</strong><br /><small>{row.assetCode} · {row.availabilityStatus}</small></td>
                  {isSuperAdmin && <td>{row.departmentCode}</td>}
                  <td>{formatDateTime(row.assessedAt)}<br /><small>by {row.assessedBy || 'unknown'} · {row.reportingPeriod}</small></td>
                  <td>{formatPeso(row.purchaseCost)}<br /><small>{formatPeso(row.cumulativeRepairCost)} repairs ({Math.round(row.repairRatio * 100)}%)</small></td>
                  <td>{row.recommendation}</td>
                  <td className="assessment-notes">{row.notes}</td>
                  <td><span className={`status-badge ${decisionBadge[row.decisionStatus] || 'maintenance'}`}>{decisionLabel[row.decisionStatus] || row.decisionStatus}</span></td>
                  {isSuperAdmin && tab === 'Awaiting approval' && <td><button className="primary-action" onClick={() => openDialog({ kind: 'decide', assessment: row })}>Decide</button></td>}
                </tr>
              ))}</tbody>
            </table>
            {!(tab === 'Awaiting approval' ? awaiting : decided).length && (
              <div className="empty-state">{loading ? 'Loading…' : tab === 'Awaiting approval' ? 'No retirement proposals waiting for approval.' : 'No decisions recorded yet.'}</div>
            )}
          </div>
        )}
      </section>

      {dialog && (
        <div className="modal-scrim" role="presentation" onMouseDown={() => setDialog(null)}>
          <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="retirement-dialog-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="dialog-heading">
              <div>
                <h2 id="retirement-dialog-title">{dialog.kind === 'assess' ? 'Assess equipment' : 'Decide on retirement'}</h2>
                <p>{subject.equipmentName} · {subject.assetCode}{isSuperAdmin ? ` · ${subject.departmentCode}` : ''}</p>
              </div>
              <button className="dialog-close" data-dialog-close onClick={() => setDialog(null)} aria-label="Close">×</button>
            </div>
            <div className="info-callout">
              {dialog.kind === 'assess'
                ? <>Purchase {formatPeso(subject.acquisitionCost)} · repairs {formatPeso(subject.repairCost)} ({ratioText(subject.repairCost, subject.acquisitionCost)}). {subject.reasons.length ? `Flagged: ${subject.reasons.join('; ')}.` : 'No retirement criteria met.'}</>
                : <>Proposed by {subject.assessedBy || 'the department'}: “{subject.notes}”. Criteria met: {subject.recommendation}.</>}
            </div>
            {error && <p className="save-error" role="alert">{error}</p>}
            <form className="admin-form" onSubmit={submit}>
              <fieldset className="decision-options">
                <legend>Decision *</legend>
                <label className="check-row"><input type="radio" name="decision" checked={decision === 'Keep'} onChange={() => setDecision('Keep')} /> {dialog.kind === 'assess' ? 'Keep in service' : 'Reject: keep in service'}</label>
                <label className="check-row"><input type="radio" name="decision" checked={decision === 'Retire'} onChange={() => setDecision('Retire')} /> {dialog.kind === 'assess' ? 'Propose retirement (SuperAdmin approves)' : 'Approve retirement (status becomes Retired)'}</label>
              </fieldset>
              <label>{dialog.kind === 'assess' ? 'Reason for your decision *' : 'Note to the department *'}
                <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={dialog.kind === 'assess' ? 1000 : 500} required placeholder={decision === 'Retire' ? 'e.g. Motherboard failed twice; replacement costs more than a new unit' : 'e.g. Still works well; repairs were minor'} />
              </label>
              <div className="form-actions">
                <button type="button" className="secondary-action" onClick={() => setDialog(null)}>Cancel</button>
                <button className="primary-action" disabled={busy}>{busy ? 'Saving…' : dialog.kind === 'assess' ? 'Save assessment' : 'Save decision'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </Layout>
  )
}

export default RetirementAssessment
