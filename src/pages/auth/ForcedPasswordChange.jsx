import { useState } from 'react'
import { apiFetch } from '../../api/client.js'
import seal from '../../assets/campus-seal.png'
import { clearCurrentUser, getCurrentUser, markPasswordChanged, passwordProblem } from './localAuth.js'

const fields = [
  ['current', 'Temporary password', 'current-password'],
  ['next', 'New password', 'new-password'],
  ['confirm', 'Confirm new password', 'new-password'],
]

/** Shown after signing in with a temporary password: the account cannot be used until the password is replaced. */
function ForcedPasswordChange({ onDone }) {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    const problem = passwordProblem(form.current, form.next, form.confirm)
    if (problem) return setError(problem)
    setSaving(true)
    setError('')
    try {
      const result = await apiFetch('/auth/change-password', { method: 'POST', body: { currentPassword: form.current, newPassword: form.next } })
      markPasswordChanged(result?.token)
      onDone()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const signOut = () => {
    clearCurrentUser()
    window.location.assign('/login')
  }

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-single">
        <div className="auth-right">
          <div className="auth-form-wrap">
            <div className="auth-form-header">
              <img src={seal} alt="Campus seal" className="auth-seal" />
              <h2>Set your own password</h2>
              <p>{getCurrentUser()?.name}, you signed in with a temporary password. Choose a new one to continue. Use at least 8 characters with a letter and a number.</p>
            </div>
            <form className="auth-form" onSubmit={submit} noValidate>
              {fields.map(([name, label, autoComplete]) => (
                <div className="auth-field" key={name}>
                  <label htmlFor={`forced-${name}`}>{label}</label>
                  <div className="auth-input-wrap">
                    <input id={`forced-${name}`} type="password" autoComplete={autoComplete} required value={form[name]}
                      onChange={(event) => { setForm({ ...form, [name]: event.target.value }); setError('') }} />
                  </div>
                </div>
              ))}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button type="submit" className="auth-submit" disabled={saving}>{saving ? 'Saving…' : 'Save password and continue'}</button>
              <button type="button" className="auth-show-pw auth-signout" onClick={signOut}>Sign out instead</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ForcedPasswordChange
