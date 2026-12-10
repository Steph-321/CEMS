import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../../../api/client.js'
import { generateTemporaryPassword } from './temporaryPassword.js'
import { readSignedInUser, roleLabel } from './userHelpers.js'

const GMAIL_ADDRESS_ERROR = 'Enter a valid Gmail address.'

/**
 * Verifies the Gmail address before creating an account.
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
  const [sendingVerification, setSendingVerification] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(null)
  const [verifiedEmail, setVerifiedEmail] = useState('')
  const [verificationProof, setVerificationProof] = useState('')
  const [verification, setVerification] = useState(null)
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', ''])
  const [resendSeconds, setResendSeconds] = useState(0)
  const [verificationInvalid, setVerificationInvalid] = useState(false)
  const otpInputs = useRef([])

  useEffect(() => {
    let cancelled = false
    apiFetch('/department')
      .then((list) => { if (!cancelled) setDepartments(list.filter((item) => item.isActive && !item.isArchived)) })
      .catch((loadError) => { if (!cancelled) setError(loadError.message) })
    return () => { cancelled = true }
  }, [])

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

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const set = (field) => (event) => {
    const { value } = event.target
    setForm((current) => ({ ...current, [field]: value }))
  }
  const ownDepartment = departments.find((item) => item.code === me?.department)

  const startEmailVerification = async (email) => {
    const challenge = await apiFetch('/users/registration-email-verifications', {
      method: 'POST',
      body: { email },
    })
    setVerification(challenge)
    setVerificationInvalid(false)
    setOtpDigits(['', '', '', '', '', ''])
    setError('')
  }

  const createUser = async (verificationId) => {
    setSaving(true)
    setError('')
    try {
      const { user, temporaryPasswordEmailed } = await apiFetch('/users', {
        method: 'POST',
        body: {
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          verificationId,
          username: form.username.trim(),
          role: isSuperAdmin ? form.role : 'Staff',
          departmentId: isSuperAdmin ? Number(form.departmentId) || null : null,
          temporaryPassword: password,
        },
      })
      setCreated({ ...user, temporaryPassword: password, temporaryPasswordEmailed })
      setVerifiedEmail(user.email)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!isValidGmailAddress(form.email)) {
      setError(GMAIL_ADDRESS_ERROR)
      return
    }

    if (verificationProof) {
      await createUser(verificationProof)
      return
    }

    setSaving(true)
    setError('')
    try {
      await startEmailVerification(form.email.trim())
    } catch (verificationStartError) {
      setError(`${verificationStartError.message} No account was created.`)
    } finally {
      setSaving(false)
    }
  }

  const retryVerification = async () => {
    if (!verification) return
    setSendingVerification(true)
    setError('')
    try {
      const challenge = await apiFetch(`/users/${verification.verificationId}/resend`, { method: 'POST' })
      setVerification(challenge)
      setVerificationInvalid(false)
      setOtpDigits(['', '', '', '', '', ''])
    } catch (verificationStartError) {
      if (verificationStartError.status === 404 || verificationStartError.status === 410) {
        try {
          await startEmailVerification(verification.email)
          return
        } catch (startError) {
          setError(`${startError.message} No account was created.`)
          return
        }
      }
      setError(`${verificationStartError.message} No account was created.`)
    } finally {
      setSendingVerification(false)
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
      const result = await apiFetch(`/users/${verification.verificationId}/verify`, {
        method: 'POST',
        body: { code },
      })
      const verificationId = verification.verificationId
      setVerifiedEmail(result.email || verification.email)
      setVerificationProof(verificationId)
      setVerification(null)
      setOtpDigits(['', '', '', '', '', ''])
      await createUser(verificationId)
    } catch (verifyError) {
      setError(verifyError.message)
      if (verifyError.status === 400) {
        setOtpDigits(['', '', '', '', '', ''])
        otpInputs.current[0]?.focus()
      }
      if (verifyError.status === 429 || verifyError.status === 410) {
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
      if (resendError.status === 410 || resendError.status === 429) {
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

  const startAnother = () => {
    setForm({ fullName: '', email: '', username: '', role: form.role, departmentId: form.departmentId })
    setPassword(generateTemporaryPassword(password))
    setCreated(null)
    setVerifiedEmail('')
    setVerificationProof('')
    setVerification(null)
    setOtpDigits(['', '', '', '', '', ''])
    setVerificationInvalid(false)
    setError('')
  }

  const busy = saving || sendingVerification || verifying || resending

  return (
    <Layout
      setPath={setPath}
      active="users"
      title={verification ? 'Verify Email Address' : created ? 'User Created' : isSuperAdmin ? 'Add New User' : 'Add New Technician'}
      subtitle={verification
        ? 'Confirm access to the Gmail address before the account is created.'
        : isSuperAdmin ? 'Create an Administrator or Technician account' : 'Create a Technician account for your department'}
      onBack={busy ? undefined : () => navigate(`${basePath}/users`)}
    >
      <section className="admin-panel">
        {verification ? (
          <div className="user-otp-view">
            <div className="user-otp-heading">
              <h2>{verificationInvalid ? 'Request a new code' : 'Check your email'}</h2>
              <p>
                {verificationInvalid
                  ? 'No account has been created. This code can no longer be used; request a new one to continue.'
                  : <>We sent a 6-digit code to <strong>{maskEmail(verification.email)}</strong>. It expires in 5 minutes. If it doesn’t arrive, check the address; no account is created until the code is verified.</>}
              </p>
            </div>
            {error && <p className="save-error" role="alert">{error}</p>}
            {!verificationInvalid ? (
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
                    {verifying ? 'Verifying…' : 'Verify email'}
                  </button>
                </form>
                <p className="form-note user-otp-note">The code can be used once. After five incorrect attempts, request a new code.</p>
                <div className="user-otp-actions">
                  <button type="button" className="secondary-action" onClick={resendOtp} disabled={resending || resendSeconds > 0}>
                    {resending
                      ? 'Sending…'
                      : resendSeconds > 0
                        ? `Resend code in ${String(Math.floor(resendSeconds / 60)).padStart(2, '0')}:${String(resendSeconds % 60).padStart(2, '0')}`
                        : 'Resend code'}
                  </button>
                  <button type="button" className="secondary-action" onClick={() => navigate(`${basePath}/users`)} disabled={verifying || resending}>Back to User Management</button>
                </div>
              </>
            ) : (
              <div className="user-otp-actions">
                <button type="button" className="primary-action" onClick={retryVerification} disabled={sendingVerification}>
                  {sendingVerification ? 'Sending…' : 'Request a new code'}
                </button>
                <button type="button" className="secondary-action" onClick={() => navigate(`${basePath}/users`)} disabled={sendingVerification}>Back to User Management</button>
              </div>
            )}
          </div>
        ) : created ? (
          <>
            <div className="info-callout success-callout" role="status">
              <strong>{created.fullName}</strong> ({roleLabel(created.role)}, {created.departmentCode}) was created.
              {verifiedEmail
                ? <> The email address <strong>{verifiedEmail}</strong> is verified.</>
                : ' Verify the Gmail address before handing over the account.'}
            </div>
            {sendingVerification && <p className="form-note" role="status">Sending the verification email…</p>}
            <div className="detail-pairs">
              <div><span>Username</span><strong>{created.username}</strong></div>
              <div><span>Temporary password</span><strong className="temporary-password">{created.temporaryPassword}</strong></div>
            </div>
            {created.temporaryPasswordEmailed ? (
              <p className="form-note">The username and temporary password were emailed to the user. It expires in 30 minutes, and they must change it after signing in.</p>
            ) : (
              <p className="save-error" role="alert">The account was created, but the email could not be sent. Give the temporary password to the user privately; it expires in 30 minutes.</p>
            )}
            <div className="action-row">
              <button className="primary-action" onClick={startAnother} disabled={busy}>Add another</button>
              <button className="secondary-action" onClick={() => navigate(`${basePath}/users`)} disabled={busy}>Back to User Management</button>
            </div>
          </>
        ) : (
          <>
            {error && <p className="save-error" role="alert">{error}</p>}
            {verificationProof && !created && (
              <p className="info-callout success-callout" role="status">
                The Gmail address is verified. Save to create the account.
              </p>
            )}
            <form className="admin-form" onSubmit={submit}>
              <div className="admin-form-grid">
                <div className="subpanel">
                  <h3>User Information</h3>
                  <label>Full Name *<input value={form.fullName} onChange={set('fullName')} maxLength={120} placeholder="Enter full name" required /></label>
                  <label>Email Address *
                    <input
                      type="email"
                      value={form.email}
                      onChange={(event) => {
                        const value = event.target.value
                        setForm((current) => ({ ...current, email: value }))
                        if (verifiedEmail && value.trim().toLowerCase() !== verifiedEmail.toLowerCase()) {
                          setVerifiedEmail('')
                          setVerificationProof('')
                        }
                        setError('')
                      }}
                      onInvalid={(event) => {
                        event.preventDefault()
                        setError(GMAIL_ADDRESS_ERROR)
                      }}
                      maxLength={150}
                      placeholder="name@gmail.com"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <p className="form-note">Use a Gmail address you can access. We’ll send a verification code; the account is created only after the code is confirmed.</p>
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
                <button type="button" className="secondary-action" onClick={() => navigate(`${basePath}/users`)} disabled={saving}>Cancel</button>
                <button type="submit" className="primary-action" disabled={busy}>
                  {saving ? (verificationProof ? 'Creating…' : 'Sending code…') : verificationProof ? 'Create User' : 'Verify Gmail & Continue'}
                </button>
              </div>
            </form>
          </>
        )}
      </section>
    </Layout>
  )
}

export default AddUser

function isValidGmailAddress(value) {
  const email = value.trim()
  const separator = email.lastIndexOf('@')
  if (separator <= 0 ||
    separator !== email.indexOf('@') ||
    email.slice(separator + 1).toLowerCase() !== 'gmail.com') return false

  const localPart = email.slice(0, separator)
  if (localPart.length < 6 || localPart.length > 30 ||
    !/^[a-z0-9]+(?:\.[a-z0-9]+)*$/i.test(localPart)) return false

  const normalizedLocalPart = localPart.replace(/\./g, '')
  return !/^(?:test|fake|invalid|example|nonexistent|doesnotexist|notreal|unknown|dummy|sample|noaccount|noemail|nobody|none)(?:user|account|email|address|name|gmail)?[0-9]*$/i.test(normalizedLocalPart)
}

function maskEmail(email) {
  const [localPart, domain] = email.split('@')
  if (!domain) return email
  return `${localPart.slice(0, 1)}${'*'.repeat(Math.max(2, localPart.length - 1))}@${domain}`
}
