import { useEffect, useRef, useState } from 'react'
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
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [verification, setVerification] = useState(null)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [resendSeconds, setResendSeconds] = useState(0)
  const [verificationInvalid, setVerificationInvalid] = useState(false)
  const otpInputs = useRef([])

  useEffect(() => {
    if (!verification) return undefined
    const updateCountdown = () => {
      setResendSeconds(Math.max(0, Math.ceil(
        (Date.parse(verification.resendAvailableAt) - Date.now()) / 1000,
      )))
    }
    updateCountdown()
    const timer = window.setInterval(updateCountdown, 250)
    return () => window.clearInterval(timer)
  }, [verification])

  useEffect(() => {
    if (verification && !verificationInvalid) otpInputs.current[0]?.focus()
  }, [verification, verificationInvalid])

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

  const cancelVerification = async () => {
    if (!verification?.verificationId) return
    try {
      await apiFetch(`/users/${verification.verificationId}`, { method: 'DELETE' })
    } catch (cancelError) {
      if (cancelError.status !== 404) throw cancelError
    }
    setVerification(null)
    setOtpDigits(['', '', '', '', '', ''])
    setVerificationInvalid(false)
  }

  const leaveRegistration = async () => {
    setError('')
    try {
      await cancelVerification()
      navigate(`${basePath}/users`)
    } catch (cancelError) {
      setError(cancelError.message)
    }
  }

  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value })
  const ownDepartment = departments.find((item) => item.code === me?.department)

  const submit = async (event) => {
    event.preventDefault()
    if (!form.fullName.trim() || !form.email.trim() || !form.username.trim() || !password) {
      setError('Complete all required fields before continuing.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const challenge = await apiFetch('/users', {
        method: 'POST',
        body: {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          username: form.username.trim(),
          role: isSuperAdmin ? form.role : 'Staff',
          departmentId: isSuperAdmin ? Number(form.departmentId) || null : null,
          temporaryPassword: password,
        },
      })
      setVerification(challenge)
      setVerificationInvalid(false)
      setOtpDigits(['', '', '', '', '', ''])
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const verifyOtp = async (event) => {
    event.preventDefault()
    const code = otpDigits.join('')
    if (!/^\d{6}$/.test(code)) {
      setError('Enter all six digits from the email.')
      return
    }

    setVerifying(true)
    setError('')
    try {
      const user = await apiFetch(`/users/${verification.verificationId}/verify`, {
        method: 'POST',
        body: { code },
      })
      setCreated({ ...user, temporaryPassword: password })
      setVerification(null)
      setOtpDigits(['', '', '', '', '', ''])
    } catch (verifyError) {
      setError(verifyError.message)
      if (verifyError.status === 400) {
        setOtpDigits(['', '', '', '', '', ''])
        otpInputs.current[0]?.focus()
      }
      if (verifyError.status === 429 && verifyError.message.startsWith('Too many incorrect codes')) {
        setVerificationInvalid(true)
      }
      if (verifyError.status === 410 && verifyError.message.startsWith('This registration has expired')) {
        setVerificationInvalid(true)
      }
    } finally {
      setVerifying(false)
    }
  }

  const resendOtp = async () => {
    if (!verification || resendSeconds > 0) return
    setResending(true)
    setError('')
    try {
      const challenge = await apiFetch(`/users/${verification.verificationId}/resend`, { method: 'POST' })
      setVerification(challenge)
      setOtpDigits(['', '', '', '', '', ''])
    } catch (resendError) {
      setError(resendError.message)
      if (resendError.retryAfterSeconds) {
        setVerification((current) => current && ({
          ...current,
          resendAvailableAt: new Date(Date.now() + resendError.retryAfterSeconds * 1000).toISOString(),
        }))
      }
      if (resendError.status === 410 ||
        (resendError.status === 429 && resendError.message.startsWith('Too many verification emails'))) {
        setVerificationInvalid(true)
      }
    } finally {
      setResending(false)
    }
  }

  const changeOtpDigit = (index, event) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 6)
    if (digits.length > 1) {
      setOtpDigits(Array.from({ length: 6 }, (_, position) => digits[position] || ''))
      setError('')
      otpInputs.current[Math.min(digits.length, 6) - 1]?.focus()
      return
    }
    const digit = digits.slice(-1)
    setOtpDigits((current) => current.map((value, position) => position === index ? digit : value))
    setError('')
    if (digit && index < otpInputs.current.length - 1) otpInputs.current[index + 1]?.focus()
  }

  const handleOtpKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      event.preventDefault()
      if (otpDigits[index]) {
        setOtpDigits((current) => current.map((digit, position) => position === index ? '' : digit))
      } else if (index > 0) {
        setOtpDigits((current) => current.map((digit, position) => position === index - 1 ? '' : digit))
        otpInputs.current[index - 1]?.focus()
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      otpInputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < otpInputs.current.length - 1) {
      otpInputs.current[index + 1]?.focus()
    }
  }

  const pasteOtp = (event) => {
    const digits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!digits) return
    event.preventDefault()
    setOtpDigits(Array.from({ length: 6 }, (_, index) => digits[index] || ''))
    setError('')
    otpInputs.current[Math.min(digits.length, 6) - 1]?.focus()
  }

  const editRegistration = async () => {
    setError('')
    try {
      await cancelVerification()
    } catch (cancelError) {
      setError(cancelError.message)
    }
  }

  const startAnother = () => {
    setForm({ fullName: '', email: '', username: '', role: form.role, departmentId: form.departmentId })
    setPassword(generateTemporaryPassword(password))
    setCreated(null)
    setError('')
  }

  return (
    <Layout
      setPath={setPath}
      active="users"
      title={verification ? 'Verify Email Address' : isSuperAdmin ? 'Add New User' : 'Add New Technician'}
      subtitle={verification
        ? 'Confirm the email address before creating this account'
        : isSuperAdmin ? 'Create an Administrator or Technician account' : 'Create a Technician account for your department'}
      onBack={saving || verifying || resending ? undefined : verification ? editRegistration : leaveRegistration}
    >
      <section className="admin-panel">

        {created ? (
          <>
            <div className="info-callout success-callout" role="status">
              <strong>{created.fullName}</strong> ({roleLabel(created.role)}, {created.departmentCode}) was created with a verified email address.
              Give them these sign-in details privately. The password is shown only once.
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
        ) : verification ? (
          <div className="user-otp-view">
            <div className="user-otp-heading">
              <h2>{verificationInvalid ? 'Verification needs a restart' : 'Check your email'}</h2>
              <p>
                {verificationInvalid
                  ? 'This verification can no longer be used. Return to the form to start a new registration.'
                  : <>We sent a 6-digit code to <strong>{maskEmail(verification.email)}</strong>. It expires 5 minutes after it was sent.</>}
              </p>
            </div>
            {error && <p className="save-error" role="alert">{error}</p>}
            {!verificationInvalid && (
              <>
                <form className="admin-form" onSubmit={verifyOtp}>
                  <fieldset className="user-otp-fieldset">
                    <legend>Enter verification code</legend>
                    <div className="user-otp-digits" onPaste={pasteOtp}>
                      {otpDigits.map((digit, index) => (
                        <input
                          key={index}
                          ref={(element) => { otpInputs.current[index] = element }}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={index === 0 ? 6 : 1}
                          autoComplete={index === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Digit ${index + 1} of 6`}
                          value={digit}
                          onChange={(event) => changeOtpDigit(index, event)}
                          onKeyDown={(event) => handleOtpKeyDown(index, event)}
                          disabled={verifying}
                        />
                      ))}
                    </div>
                  </fieldset>
                  <button
                    type="submit"
                    className="primary-action user-otp-verify"
                    disabled={verifying || otpDigits.some((digit) => !digit)}
                  >
                    {verifying ? 'Verifying…' : 'Verify OTP'}
                  </button>
                </form>
                <p className="form-note user-otp-note">For your security, the code can be used once. After five incorrect attempts, you’ll need to restart.</p>
                <div className="user-otp-actions">
                  <button type="button" className="secondary-action" onClick={resendOtp} disabled={resending || resendSeconds > 0}>
                    {resending
                      ? 'Sending…'
                      : resendSeconds > 0
                        ? `Resend OTP in ${String(Math.floor(resendSeconds / 60)).padStart(2, '0')}:${String(resendSeconds % 60).padStart(2, '0')}`
                        : 'Resend OTP'}
                  </button>
                  <button type="button" className="secondary-action" onClick={editRegistration} disabled={verifying || resending}>Edit details</button>
                      <button type="button" className="secondary-action" onClick={leaveRegistration} disabled={verifying || resending}>Cancel registration</button>
                </div>
              </>
            )}
            {verificationInvalid && (
              <div className="user-otp-actions">
                <button type="button" className="primary-action" onClick={editRegistration}>Return to form</button>
                <button type="button" className="secondary-action" onClick={leaveRegistration}>Cancel registration</button>
              </div>
            )}
          </div>
        ) : (
          <>
            {error && <p className="save-error" role="alert">{error}</p>}
            <form className="admin-form" onSubmit={submit}>
              <div className="admin-form-grid">
                <div className="subpanel">
                  <h3>User Information</h3>
                  <label>Full Name *<input value={form.fullName} onChange={set('fullName')} maxLength={120} placeholder="Enter full name" required disabled={saving} /></label>
                  <label>Email Address *<input type="email" value={form.email} onChange={set('email')} maxLength={150} placeholder="name@ctu.edu.ph" required disabled={saving} /></label>
                  {isSuperAdmin ? (
                    <>
                      <label>Role *<select value={form.role} onChange={set('role')} required disabled={saving}><option value="Staff">Technician</option><option>Administrator</option></select></label>
                      <label>Department *<select value={form.departmentId} onChange={set('departmentId')} required disabled={saving}>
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
                  <label>Username *<input value={form.username} onChange={set('username')} maxLength={59} placeholder="e.g. jdelacruz" autoComplete="off" required disabled={saving} /></label>
                  <label>Temporary Password *<input value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required disabled={saving} /></label>
                  <button type="button" className="secondary-action" onClick={() => setPassword(generateTemporaryPassword(password))} disabled={saving}>Generate New Password</button>
                  <p className="form-note">At least 8 characters with a letter and a number. The user should change it after the first sign-in.</p>
                </div>
              </div>
              <p className="form-note">
                {isSuperAdmin
                  ? 'The first Administrator of a department is recorded as its department head if none is set.'
                  : 'Technicians you create appear in your user list with the rest of your department.'}
              </p>
              <div className="form-actions">
                <button type="button" className="secondary-action" onClick={leaveRegistration} disabled={saving}>Cancel</button>
                <button type="submit" className="primary-action" disabled={saving}>{saving ? 'Sending code…' : 'Save & Create User'}</button>
              </div>
            </form>
          </>
        )}
      </section>
    </Layout>
  )
}

export default AddUser

function maskEmail(email) {
  const [localPart, domain] = email.split('@')
  if (!domain) return email
  return `${localPart.slice(0, 1)}${'*'.repeat(Math.max(2, localPart.length - 1))}@${domain}`
}
