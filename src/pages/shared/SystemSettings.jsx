import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import { loadSettings } from './systemSettings.js'
import { formatDateTime } from './users/userHelpers.js'

const fields = [
  ['repairRatioPercent', 'Retirement threshold (%)', 5, 100, 'Equipment is flagged for retirement review when approved repair costs reach this share of its acquisition cost.'],
  ['unassignedOverdueDays', 'Unassigned request is overdue after (days)', 1, 30, 'Maintenance requests waiting this long for a technician are marked overdue.'],
  ['inspectionReminderDays', 'Inspection reminder (days before)', 2, 30, 'Coordinators get a reminder this many days before an inspection, plus one 24 hours before.'],
  ['quarterlyOccurrences', 'Inspections in a quarterly series', 2, 12, 'How many inspections are booked when a quarterly series is created.'],
]

/** Campus-wide settings stored in the database. SuperAdmin only; the API rejects anyone else. */
function SystemSettings({ Layout, setPath }) {
  const [form, setForm] = useState(null)
  const [meta, setMeta] = useState({ updatedAt: null, updatedBy: null })
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadSettings(true)
      .then((settings) => {
        if (cancelled) return
        setForm(Object.fromEntries(fields.map(([name]) => [name, String(settings[name])])))
        setMeta({ updatedAt: settings.updatedAt, updatedBy: settings.updatedBy })
      })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
    return () => { cancelled = true }
  }, [])

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      const result = await apiFetch('/settings', { method: 'PUT', body: Object.fromEntries(fields.map(([name]) => [name, Number(form[name])])) })
      setMeta({ updatedAt: result.updatedAt, updatedBy: result.updatedBy })
      await loadSettings(true)
      setSaved(true)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Layout setPath={setPath} active="settings" title="Settings" subtitle="Rules every department follows">
      <section className="admin-panel">
        {saved && <p className="save-message" role="status">Settings saved. They apply to every department now.</p>}
        {error && <p className="save-error" role="alert">{error}</p>}
        {!form ? <div className="empty-state">{error ? 'Settings could not be loaded.' : 'Loading settings…'}</div> : (
          <form className="admin-form" onSubmit={save}>
            <div className="admin-form-grid">
              {fields.map(([name, label, min, max, help]) => (
                <label key={name}>{label} *
                  <input type="number" min={min} max={max} step="1" required value={form[name]} onChange={(event) => { setForm({ ...form, [name]: event.target.value }); setSaved(false) }} />
                  <small className="form-note">{help} ({min}–{max})</small>
                </label>
              ))}
            </div>
            <p className="form-note">{meta.updatedAt ? `Last changed ${formatDateTime(meta.updatedAt)}${meta.updatedBy ? ` by ${meta.updatedBy}` : ''}.` : 'Using the default values.'} Every change is recorded in the Activity Log.</p>
            <div className="form-actions"><button className="primary-action" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div>
          </form>
        )}
      </section>
    </Layout>
  )
}

export default SystemSettings
