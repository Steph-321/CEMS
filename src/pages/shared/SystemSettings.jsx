import { useCallback, useEffect, useState } from 'react'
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
  const [googleConnected, setGoogleConnected] = useState(null)
  const [googleStatusLoading, setGoogleStatusLoading] = useState(true)
  const [googleRefreshing, setGoogleRefreshing] = useState(false)
  const [googleConnecting, setGoogleConnecting] = useState(false)
  const [googleError, setGoogleError] = useState('')

  const getGoogleConnectionStatus = useCallback(async () => {
    const status = await apiFetch('/google/status')
    return Boolean(status?.connected)
  }, [])

  const handleRefreshGoogleStatus = async () => {
    setGoogleRefreshing(true)
    try {
      setGoogleConnected(await getGoogleConnectionStatus())
      setGoogleError('')
    } catch (statusError) {
      setGoogleConnected(null)
      setGoogleError(statusError.message)
    } finally {
      setGoogleRefreshing(false)
    }
  }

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

  useEffect(() => {
    let active = true
    const checkGoogleStatus = async () => {
      try {
        const connected = await getGoogleConnectionStatus()
        if (active) {
          setGoogleConnected(connected)
          setGoogleError('')
        }
      } catch (statusError) {
        if (active) {
          setGoogleConnected(null)
          setGoogleError(statusError.message)
        }
      } finally {
        if (active) setGoogleStatusLoading(false)
      }
    }

    void checkGoogleStatus()
    window.addEventListener('focus', checkGoogleStatus)
    return () => {
      active = false
      window.removeEventListener('focus', checkGoogleStatus)
    }
  }, [getGoogleConnectionStatus])

  const connectGoogle = async () => {
    setGoogleError('')
    const authWindow = window.open('about:blank', '_blank', 'popup,width=600,height=720')
    if (!authWindow) {
      setGoogleError('Your browser blocked the Google sign-in window. Allow pop-ups for CEMS and try again.')
      return
    }
    authWindow.opener = null
    setGoogleConnecting(true)
    try {
      const response = await apiFetch('/google/authorization-url')
      if (typeof response?.authorizationUrl !== 'string') {
        throw new Error('The API did not return a Google authorization URL.')
      }
      const authorizationUrl = new URL(response.authorizationUrl)
      if (authorizationUrl.protocol !== 'https:' || authorizationUrl.hostname !== 'accounts.google.com') {
        throw new Error('The API returned an invalid Google authorization URL.')
      }
      authWindow.location.assign(authorizationUrl.href)
    } catch (connectError) {
      authWindow.close()
      setGoogleError(connectError.message)
    } finally {
      setGoogleConnecting(false)
    }
  }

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
      <section className="admin-panel">
        <div className="panel-heading">
          <div>
            <h2>Google integration</h2>
            <p>Connect the system account used for email verification and calendar events.</p>
          </div>
          <span className={`status-badge ${googleConnected ? 'available' : 'maintenance'}`} role="status">
            {googleStatusLoading && googleConnected === null
              ? 'Checking'
              : googleConnected
                ? 'Connected'
                : googleConnected === false
                  ? 'Not connected'
                  : 'Status unavailable'}
          </span>
        </div>
        {googleError && <p className="save-error" role="alert">{googleError}</p>}
        <div className="form-actions">
          <button type="button" className="primary-action" onClick={connectGoogle} disabled={googleConnecting}>
            {googleConnecting ? 'Opening Google…' : googleConnected ? 'Reconnect Google' : 'Connect Google'}
          </button>
          <button type="button" className="secondary-action" onClick={handleRefreshGoogleStatus} disabled={googleStatusLoading || googleRefreshing}>
            {googleStatusLoading || googleRefreshing ? 'Checking…' : 'Refresh status'}
          </button>
        </div>
      </section>
    </Layout>
  )
}

export default SystemSettings
