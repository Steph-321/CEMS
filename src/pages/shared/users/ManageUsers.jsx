import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { generateTemporaryPassword } from './temporaryPassword.js'
import { departmentLabel, formatDateTime, readSignedInUser, roleLabel } from './userHelpers.js'

async function loadUsers() {
  const [users, departments] = await Promise.all([apiFetch('/users'), apiFetch('/department')])
  return { users, departments }
}

/**
 * User accounts from the database.
 * SuperAdmin: every account. Administrator: the Staff (technician) accounts in their department.
 * Accounts are deactivated, never deleted.
 */
function ManageUsers({ Layout, setPath, basePath }) {
  const me = readSignedInUser()
  const isSuperAdmin = me?.role === 'SuperAdmin'

  const [data, setData] = useState({ users: [], departments: [] })
  const [loadState, setLoadState] = useState('loading')
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('All Roles')
  const [status, setStatus] = useState('All Status')
  const [department, setDepartment] = useState('All Departments')
  const [mode, setMode] = useState('list') // list | edit
  const [selectedId, setSelectedId] = useState(null)
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmStatus, setConfirmStatus] = useState(null)
  const [resetPassword, setResetPassword] = useState('')

  useEffect(() => {
    let cancelled = false
    loadUsers()
      .then((result) => {
        if (cancelled) return
        setData(result)
        setLoadState('ready')
      })
      .catch((loadFailure) => {
        if (cancelled) return
        setLoadError(loadFailure.message)
        setLoadState('error')
      })
    return () => { cancelled = true }
  }, [])

  const { users, departments } = data
  const selected = users.find((user) => user.userId === selectedId)
  const activeDepartments = departments.filter((item) => item.isActive && !item.isArchived)

  const visible = useMemo(() => users.filter((user) => {
    const text = `${user.fullName} ${user.username} ${user.email}`.toLowerCase()
    return text.includes(search.trim().toLowerCase())
      && (role === 'All Roles' || user.role === role)
      && (status === 'All Status' || user.accountStatus === status)
      && (department === 'All Departments' || departmentLabel(user) === department)
  }), [users, search, role, status, department])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const refresh = async () => setData(await loadUsers())

  const startEdit = (user) => {
    setSelectedId(user.userId)
    setDraft({
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId ?? '',
    })
    setResetPassword('')
    setError('')
    setNotice('')
    setMode('edit')
  }

  const saveEdit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/users/${selectedId}`, {
        method: 'PUT',
        body: {
          fullName: draft.fullName,
          username: draft.username,
          email: draft.email,
          role: isSuperAdmin ? draft.role : null,
          departmentId: isSuperAdmin && draft.departmentId ? Number(draft.departmentId) : null,
        },
      })
      await refresh()
      setNotice('Changes saved.')
      setMode('list')
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const issueTemporaryPassword = async () => {
    const password = generateTemporaryPassword(resetPassword)
    setError('')
    try {
      await apiFetch(`/users/${selectedId}/reset-password`, { method: 'POST', body: { temporaryPassword: password } })
      setResetPassword(password)
      await refresh()
    } catch (resetError) {
      setError(resetError.message)
    }
  }

  const changeStatus = async () => {
    const user = confirmStatus
    setConfirmStatus(null)
    setError('')
    try {
      await apiFetch(`/users/${user.userId}/${user.accountStatus === 'Active' ? 'deactivate' : 'activate'}`, { method: 'PATCH' })
      await refresh()
      setNotice(`${user.fullName} was ${user.accountStatus === 'Active' ? 'deactivated' : 'activated'}.`)
    } catch (statusError) {
      setError(statusError.message)
    }
  }

  const resetFilters = () => {
    setSearch('')
    setRole('All Roles')
    setStatus('All Status')
    setDepartment('All Departments')
  }

  if (loadState !== 'ready') {
    return (
      <Layout setPath={setPath} active="users" title="User Management">
        <section className="admin-panel">
          {loadState === 'loading'
            ? <p className="form-note" role="status">Loading users…</p>
            : <p className="save-error" role="alert">{loadError}</p>}
        </section>
      </Layout>
    )
  }

  const isOwnAccount = (user) => String(user.userId) === String(me?.id)
  const editingSuperAdmin = selected?.role === 'SuperAdmin'

  return (
    <Layout
      setPath={setPath}
      active="users"
      title={mode === 'edit' ? `Edit ${selected?.fullName || 'User'}` : 'User Management'}
      subtitle={mode === 'edit'
        ? `${roleLabel(selected?.role)} · ${selected ? departmentLabel(selected) : ''}`
        : isSuperAdmin ? 'Every account in the system' : 'Technician accounts in your department'}
      onBack={mode === 'edit' ? () => setMode('list') : undefined}
      actions={mode === 'list' && (
        <button className="primary-action" onClick={() => navigate(`${basePath}/users/add`)}>＋ Add New {isSuperAdmin ? 'User' : 'Technician'}</button>
      )}
    >
      {mode === 'list' && (
        <>
          {notice && <p className="save-message" role="status">{notice}</p>}
          {error && <p className="save-error" role="alert">{error}</p>}
          <div className="user-filter-bar">
            <label>SEARCH<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, username, or email..." /></label>
            {isSuperAdmin && (
              <label>ROLE<select value={role} onChange={(event) => setRole(event.target.value)}><option>All Roles</option><option>SuperAdmin</option><option>Administrator</option><option value="Staff">Technician</option></select></label>
            )}
            <label>STATUS<select value={status} onChange={(event) => setStatus(event.target.value)}><option>All Status</option><option>Active</option><option>Deactivated</option></select></label>
            {isSuperAdmin && (
              <label>DEPARTMENT<select value={department} onChange={(event) => setDepartment(event.target.value)}>
                <option>All Departments</option>
                {departments.map((item) => <option key={item.departmentId} value={item.code}>{item.code}</option>)}
                <option value="All departments">System-wide (SuperAdmin)</option>
              </select></label>
            )}
            <button className="secondary-action" onClick={resetFilters}>⟳ Reset Filters</button>
          </div>
          <section className={`admin-panel users-panel ${isSuperAdmin ? 'with-creator' : ''}`}>
            <div className="data-table">
              <table>
                <thead>
                  <tr>
                    <th className="col-name">FULL NAME</th>
                    <th className="col-dept">DEPARTMENT</th>
                    <th className="col-username">USERNAME</th>
                    <th className="col-email">EMAIL ADDRESS</th>
                    <th className="col-role">ROLE</th>
                    <th className="col-status">STATUS</th>
                    <th className="col-login">LAST LOGIN</th>
                    {isSuperAdmin && <th className="col-created">CREATED BY</th>}
                    <th className="col-actions">ACTIONS</th>
                  </tr>
                </thead>
                <tbody>{visible.map((user) => (
                  <tr key={user.userId}>
                    <td className="col-name" data-label="Full name"><strong>{user.fullName}</strong>{isOwnAccount(user) && <small className="cell-note">You</small>}</td>
                    <td className="col-dept" data-label="Department">{departmentLabel(user)}</td>
                    <td className="col-username" data-label="Username">{user.username}</td>
                    <td className="col-email" data-label="Email">{user.email}</td>
                    <td className="col-role" data-label="Role"><span className={`role-pill ${user.role === 'Staff' ? 'staff' : ''}`}>{roleLabel(user.role)}</span></td>
                    <td className="col-status" data-label="Status">
                      <span className={`status-badge ${user.accountStatus === 'Active' ? 'user-active' : 'user-inactive'}`}>{user.accountStatus}</span>
                      {user.mustChangePassword && <small className="cell-note">Temporary password</small>}
                    </td>
                    <td className="col-login" data-label="Last login">{formatDateTime(user.lastLogin)}</td>
                    {isSuperAdmin && <td className="col-created" data-label="Created by">{user.createdBy || 'System setup'}</td>}
                    <td className="col-actions" data-label="Actions">
                      {isOwnAccount(user) ? <small className="cell-note">Your account</small> : (
                        <div className="row-actions">
                          <button className="icon-button" aria-label={`Edit ${user.fullName}`} title="Edit" onClick={() => startEdit(user)}><RowActionIcon name="edit" /></button>
                          <button
                            className="icon-button danger"
                            aria-label={`${user.accountStatus === 'Active' ? 'Deactivate' : 'Activate'} ${user.fullName}`}
                            title={user.accountStatus === 'Active' ? 'Deactivate' : 'Activate'}
                            onClick={() => setConfirmStatus(user)}
                          >
                            <RowActionIcon name={user.accountStatus === 'Active' ? 'lock' : 'unlock'} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
              {!visible.length && (
                <div className="empty-state">
                  {users.length ? 'No users match your filters.' : isSuperAdmin ? 'No users yet.' : 'You have not created any staff accounts yet.'}
                </div>
              )}
            </div>
            <div className="table-footer"><span>Showing {visible.length} of {users.length} users</span></div>
          </section>
        </>
      )}

      {mode === 'edit' && selected && draft && (
        <section className="admin-panel">
          {error && <p className="save-error" role="alert">{error}</p>}
          <form className="admin-form" onSubmit={saveEdit}>
            <div className="admin-form-grid">
              <div className="subpanel">
                <h3>User Information</h3>
                <label>Full Name *<input value={draft.fullName} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} maxLength={120} required /></label>
                <label>Email Address *<input type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} maxLength={150} required /></label>
                {isSuperAdmin && !editingSuperAdmin ? (
                  <>
                    <label>Role *<select value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })}><option value="Staff">Technician</option><option>Administrator</option></select></label>
                    <label>Department *<select value={draft.departmentId} onChange={(event) => setDraft({ ...draft, departmentId: event.target.value })} required>
                      <option value="">Select department</option>
                      {activeDepartments.map((item) => <option key={item.departmentId} value={item.departmentId}>{item.code} — {item.name}</option>)}
                    </select></label>
                  </>
                ) : (
                  <label>Role<input value={`${roleLabel(selected.role)} · ${departmentLabel(selected)}`} readOnly tabIndex={-1} /></label>
                )}
              </div>
              <div className="subpanel">
                <h3>Account</h3>
                <label>Username *<input value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} maxLength={59} required /></label>
                <div>
                  <button type="button" className="secondary-action" onClick={issueTemporaryPassword}>Reset password</button>
                  <p className="form-note">Sets a new temporary password right away. Give it to the user; they should change it after signing in.</p>
                  {resetPassword && (
                    <div className="info-callout success-callout" role="status">
                      New temporary password: <strong className="temporary-password">{resetPassword}</strong><br />
                      Copy it now. It will not be shown again.
                    </div>
                  )}
                </div>
                <p className="form-note">Created {formatDateTime(selected.createdAt)}{selected.createdBy ? ` by ${selected.createdBy}` : ''}. Last login: {formatDateTime(selected.lastLogin)}.</p>
              </div>
            </div>
            <div className="form-actions">
              <button type="button" className="secondary-action" onClick={() => setMode('list')}>Cancel</button>
              <button className="primary-action" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</button>
            </div>
          </form>
        </section>
      )}

      {confirmStatus && (
        <div className="modal-scrim" role="presentation" onMouseDown={() => setConfirmStatus(null)}>
          <section className="admin-dialog" role="dialog" aria-modal="true" aria-labelledby="user-status-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="dialog-heading">
              <div><h2 id="user-status-title">{confirmStatus.accountStatus === 'Active' ? 'Deactivate' : 'Activate'} {confirmStatus.fullName}?</h2><p>{confirmStatus.username}</p></div>
              <button className="dialog-close" data-dialog-close onClick={() => setConfirmStatus(null)} aria-label="Close">×</button>
            </div>
            <div className={`info-callout ${confirmStatus.accountStatus === 'Active' ? 'danger-callout' : ''}`}>
              {confirmStatus.accountStatus === 'Active'
                ? 'They will not be able to sign in. The account and all its records are kept, and you can activate it again at any time.'
                : 'They will be able to sign in again with their current password.'}
            </div>
            <div className="form-actions">
              <button className="secondary-action" onClick={() => setConfirmStatus(null)}>Cancel</button>
              <button className="primary-action" onClick={changeStatus}>{confirmStatus.accountStatus === 'Active' ? 'Deactivate' : 'Activate'}</button>
            </div>
          </section>
        </div>
      )}
    </Layout>
  )
}

function RowActionIcon({ name }) {
  const paths = {
    edit: <><path d="M9.8 3.2 12.8 6.2M2.5 13.5l3.2-.7 7.1-7.1a1.6 1.6 0 0 0-2.3-2.3l-7.1 7.1-.9 3z" /><path d="M8.5 13.5h5" /></>,
    lock: <><rect x="3.5" y="7" width="9" height="6.5" rx="1.2" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></>,
    unlock: <><rect x="3.5" y="7" width="9" height="6.5" rx="1.2" /><path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" /></>,
  }
  return (
    <svg className="row-action-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
  )
}

export default ManageUsers
