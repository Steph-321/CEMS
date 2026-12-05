import { useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { dateKey } from '../staff/scheduler/scheduleDateUtils.js'
import { issueCategories, severities } from './maintenance/maintenanceDisplay.js'
import { PhotoInput } from './Photo.jsx'

const outcomes = [
  ['Passed', 'Good'],
  ['Conditional', 'Fair'],
  ['Failed', 'Needs Repair'],
]
const conditions = ['Good', 'Fair', 'Needs Repair', 'Unserviceable']

/**
 * Inspection result on a calendar appointment. Recording it (POST /api/inspections) completes the appointment,
 * updates the equipment's condition, and on Failed opens a maintenance request for the Administrators.
 */
function InspectionResultPanel({ schedule, canRecord, onRecorded, onViewResult }) {
  const [form, setForm] = useState({ outcome: 'Passed', conditionFound: 'Good', findings: '', nextInspectionDate: '', photoFileName: '', issueCategory: 'Hardware Failure', severity: 'Medium' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const today = dateKey(new Date())
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value })

  if (schedule.status === 'Cancelled') return null

  if (schedule.inspectionId) {
    return (
      <div className="inspection-result-panel">
        <strong>Result recorded: {schedule.inspectionOutcome}</strong>
        {onViewResult && <button type="button" className="staff-schedule-view-asset" onClick={() => onViewResult(schedule.inspectionId)}>View inspection result <span aria-hidden="true">→</span></button>}
      </div>
    )
  }
  if (schedule.date > today) return <p className="staff-schedule-permission-note">The inspection result can be recorded on or after {schedule.date}.</p>
  if (!canRecord) return <p className="staff-schedule-permission-note">Waiting for {schedule.coordinator || 'the coordinator'} to record the result.</p>

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const failed = form.outcome === 'Failed'
      const result = await apiFetch('/inspections', {
        method: 'POST',
        body: {
          scheduleId: schedule.scheduleId,
          outcome: form.outcome,
          conditionFound: form.conditionFound,
          findings: form.findings.trim() || null,
          nextInspectionDate: form.nextInspectionDate || null,
          photoFileName: form.photoFileName || null,
          issueCategory: failed ? form.issueCategory : null,
          severity: failed ? form.severity : null,
        },
      })
      await onRecorded(result.followUpRequestCode
        ? `Result saved. ${result.followUpRequestCode} was opened for the repair.`
        : 'Inspection result saved.')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="staff-schedule-drawer-form inspection-result-panel" onSubmit={submit}>
      <strong>Record the inspection result</strong>
      <label>Result *
        <select value={form.outcome} onChange={(event) => {
          const condition = outcomes.find(([value]) => value === event.target.value)[1]
          setForm({ ...form, outcome: event.target.value, conditionFound: condition })
        }}>
          {outcomes.map(([value]) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label>Condition found *<select value={form.conditionFound} onChange={set('conditionFound')}>{conditions.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>Findings {form.outcome === 'Passed' ? '(optional)' : '*'}
        <textarea value={form.findings} onChange={set('findings')} maxLength={2000} required={form.outcome !== 'Passed'} placeholder="What you checked and what you found" />
      </label>
      {form.outcome === 'Failed' && (
        <>
          <p className="staff-schedule-permission-note">A maintenance request is opened for the department's Administrators.</p>
          <label>Issue category *<select value={form.issueCategory} onChange={set('issueCategory')}>{issueCategories.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Severity *<select value={form.severity} onChange={set('severity')}>{severities.map((value) => <option key={value}>{value}</option>)}</select></label>
        </>
      )}
      {!schedule.seriesId && (
        <label>Next inspection (optional)<input type="date" min={today} value={form.nextInspectionDate} onChange={set('nextInspectionDate')} /></label>
      )}
      <PhotoInput onChange={(photoFileName) => setForm((current) => ({ ...current, photoFileName }))} />
      {error && <p className="staff-schedule-form-error" role="alert">{error}</p>}
      <button type="submit" className="staff-schedule-submit-button" disabled={saving}>{saving ? 'Saving…' : 'Save result'}</button>
    </form>
  )
}

export default InspectionResultPanel
