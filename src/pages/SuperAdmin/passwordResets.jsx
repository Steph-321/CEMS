import { useCallback, useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import SuperAdminLayout from './superAdminLayout.jsx'

function fetchPendingRequests() {
  return apiFetch('/password-resets/pending')
}

function PasswordResets({ setPath }) {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')

  const loadRequests = useCallback(async () => {
    try {
      const result = await fetchPendingRequests()
      setRequests(result)
      setLoadError('')
    } catch (error) {
      setLoadError(error.message || 'Could not load password reset requests.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchPendingRequests()
      .then((result) => {
        if (!active) return
        setRequests(result)
        setLoadError('')
      })
      .catch((error) => {
        if (active) setLoadError(error.message || 'Could not load password reset requests.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const issueTemporaryPassword = async (request) => {
    if (busyId) return
    setBusyId(request.id)
    setActionError('')
    setNotice('')
    try {
      await apiFetch(`/password-resets/${request.id}/issue-temporary-password`, { method: 'POST' })
      setNotice(`A temporary password was emailed to ${request.email}. It expires in 30 minutes.`)
      await loadRequests()
    } catch (error) {
      setActionError(error.message || 'Could not issue the temporary password. Try again.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <SuperAdminLayout
      setPath={setPath}
      active="password-resets"
      title="Password Reset Requests"
      subtitle="Review verified requests and issue a one-time password."
    >
      <section className="admin-panel password-reset-panel">
        <div className="panel-heading">
          <div>
            <h2>Pending requests</h2>
            <p>Temporary passwords expire 30 minutes after they are issued.</p>
          </div>
          <button type="button" className="secondary-action" onClick={loadRequests} disabled={loading}>
            Refresh
          </button>
        </div>

        {notice && <p className="auth-reset-success" role="status">{notice}</p>}
        {actionError && <p className="auth-error" role="alert">{actionError}</p>}
        {loadError && <p className="auth-error" role="alert">{loadError}</p>}
        {loading ? (
          <p className="password-reset-empty" role="status">Loading requests…</p>
        ) : requests.length === 0 && !loadError ? (
          <p className="password-reset-empty">There are no pending password reset requests.</p>
        ) : requests.length > 0 ? (
          <div className="password-reset-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Email</th>
                  <th scope="col">Verified</th>
                  <th scope="col">Account</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <td data-label="User">{request.fullName}</td>
                    <td data-label="Email">{request.email}</td>
                    <td data-label="Verified">{request.verifiedAtUtc ? new Date(request.verifiedAtUtc).toLocaleString() : '—'}</td>
                    <td data-label="Account">{request.accountStatus}</td>
                    <td data-label="Action">
                      <button
                        type="button"
                        className="primary-action"
                        disabled={busyId !== '' || request.accountStatus !== 'Active'}
                        onClick={() => issueTemporaryPassword(request)}
                      >
                        {busyId === request.id ? 'Sending…' : 'Generate & send'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </SuperAdminLayout>
  )
}

export default PasswordResets
