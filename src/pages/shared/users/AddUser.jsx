import { useEffect, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { generateTemporaryPassword } from './temporaryPassword.js'
import { readSignedInUser, roleLabel } from './userHelpers.js'

/**
 * Creates an account in the database.
 * SuperAdmin: Administrator or Staff in any active department.
 * Administrator: Staff only, always in their own department.
 */
function AddUser({ Layout, setPath, basePath }) {
  const me = readSignedInUser()
  const isSuperAdmin = me?.role === 'SuperAdmin'

  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState({ fullName: '', email: '', username: '', role: 'Staff', departmentId: '' })
  const [password, setPassword] = useState(() => generateTemporaryPassword())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)

  useEffect(() => {
    let cancelled = false
    apiFetch('/department')
      .then((list) => { if (!cancelled) setDepartments(list.filter((item) => item.isActive && !item.isArchived)) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
    return () => { cancelled = true }
  }, [])

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value })
  const ownDepartment = departments.find((item) => item.code === me?.department)

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const user = await apiFetch('/users', {
        method: 'POST',
        body: {
          fullName: form.fullName,
          email: form.email,
          username: form.username,
          role: isSuperAdmin ? form.role : 'Staff',
          departmentId: isSuperAdmin ? Number(form.departmentId) || null : null,
          temporaryPassword: password,
        },
      })
      setCreated({ ...user, temporaryPassword: password })
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const startAnother = () => {
    setForm({ fullName: '', email: '', username: '', role: form.role, departmentId: form.departmentId })
    setPassword(generateTemporaryPassword(password))
    setCreated(null)
  }

  return (
    <Layout
      setPath={setPath}
      active="users"
      title={isSuperAdmin ? 'Add New User' : 'Add New Technician'}
      subtitle={isSuperAdmin ? 'Create an Administrator or Technician account' : 'Create a Technician account for your department'}
      onBack={() => navigate(`${basePath}/users`)}
    >
      <section className="admin-panel">

        {created ? (
          <>
            <div className="info-callout success-callout" role="status">
              <strong>{created.fullName}</strong> ({roleLabel(created.role)}, {created.departmentCode}) can now sign in.
              Give them these details privately. The password is shown only once.
            </div>
            <div className="detail-pairs">
              <div><span>Username</span><strong>{created.username}</strong></div>
              <div><span>Temporary password</span><strong className="temporary-password">{created.temporaryPassword}</strong></div>
            </div>
            <div className="action-row">
              <button className="primary-action" onClick={startAnother}>Add another</button>
              <button className="secondary-action" onClick={() => navigate(`${basePath}/users`)}>Back to User Management</button>
            </div>
          </>
        ) : (
          <>
            {error && <p className="save-error" role="alert">{error}</p>}
            <form className="admin-form" onSubmit={submit}>
              <div className="admin-form-grid">
                <div className="subpanel">
                  <h3>User Information</h3>
                  <label>Full Name *<input value={form.fullName} onChange={set('fullName')} maxLength={120} placeholder="Enter full name" required /></label>
                  <label>Email Address *<input type="email" value={form.email} onChange={set('email')} maxLength={150} placeholder="name@ctu.edu.ph" required /></label>
                  {isSuperAdmin ? (
                    <>
                      <label>Role *<select value={form.role} onChange={set('role')} required><option value="Staff">Technician</option><option>Administrator</option></select></label>
                      <label>Department *<select value={form.departmentId} onChange={set('departmentId')} required>
                        <option value="">Select department</option>
                        {departments.map((item) => <option key={item.departmentId} value={item.departmentId}>{item.code} — {item.name}</option>)}
                      </select></label>
                    </>
                  ) : (
                    <label>Role and department<input value={`Technician · ${ownDepartment ? `${ownDepartment.code} — ${ownDepartment.name}` : 'your department'}`} readOnly tabIndex={-1} /></label>
                  )}
                </div>
                <div className="subpanel">
                  <h3>Account Setting</h3>
                  <label>Username *<input value={form.username} onChange={set('username')} maxLength={59} placeholder="e.g. jdelacruz" autoComplete="off" required /></label>
                  <label>Temporary Password *<input value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required /></label>
                  <button type="button" className="secondary-action" onClick={() => setPassword(generateTemporaryPassword(password))}>Generate New Password</button>
                  <p className="form-note">At least 8 characters with a letter and a number. The user should change it after the first sign-in.</p>
                </div>
              </div>
              <p className="form-note">
                {isSuperAdmin
                  ? 'The first Administrator of a department is recorded as its department head if none is set.'
                  : 'Technicians you create appear in your user list with the rest of your department.'}
              </p>
              <div className="form-actions">
                <button type="button" className="secondary-action" onClick={() => navigate(`${basePath}/users`)}>Cancel</button>
                <button type="submit" className="primary-action" disabled={saving}>{saving ? 'Creating…' : 'Save & Create User'}</button>
              </div>
            </form>
          </>
        )}
      </section>
    </Layout>
  )
}

export default AddUser
