import { useState } from 'react'
import { apiFetch } from '../../api/client.js'

const empty = { current: '', next: '', confirm: '' }

/** Change the signed-in user's own password. The API checks the current password and the rules again. */
function ChangePasswordForm() {
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const field = (name) => ({ value: form[name], onChange: (event) => { setForm({ ...form, [name]: event.target.value }); setSaved(false) } })

  const submit = async (event) => {
    event.preventDefault()
    // Same rules as PasswordRules on the server, checked here for a quicker message.
    if (form.next.length < 8 || !/[A-Za-z]/.test(form.next) || !/\d/.test(form.next)) return setError('Use at least 8 characters with a letter and a number.')
    if (form.next !== form.confirm) return setError('The new passwords do not match.')
    if (form.next === form.current) return setError('Choose a password different from your current one.')
    setSaving(true)
    setError('')
    try {
      await apiFetch('/auth/change-password', { method: 'POST', body: { currentPassword: form.current, newPassword: form.next } })
      setForm(empty)
      setSaved(true)
    } catch (saveError) {
      setError(saveError.message || 'Could not change your password. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <hr className="admin-rule" />
      <div className="panel-heading"><div><h2>Change Password</h2><p>At least 8 characters, with a letter and a number.</p></div></div>
      {saved && <p className="save-message" role="status">Password changed. Use it the next time you sign in.</p>}
      {error && <p className="save-error" role="alert">{error}</p>}
      <div className="admin-form-grid">
        <label className="form-span-2">Current Password *<input type="password" autoComplete="current-password" required {...field('current')} /></label>
        <label>New Password *<input type="password" autoComplete="new-password" required {...field('next')} /></label>
        <label>Confirm New Password *<input type="password" autoComplete="new-password" required {...field('confirm')} /></label>
      </div>
      <div className="form-actions"><button type="submit" className="primary-action" disabled={saving}>{saving ? 'Saving…' : 'Change Password'}</button></div>
    </form>
  )
}

export default ChangePasswordForm
