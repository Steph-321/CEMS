import { useEffect, useState } from 'react'
import { apiFetch } from '../../api/client.js'
import seal from '../../assets/campus-seal.png'

const formatCountdown = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

function ForgotPassword({ setPath }) {
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [resendCooldownSeconds, setResendCooldownSeconds] = useState(0)
  const [serverRetryUntilMs, setServerRetryUntilMs] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  useEffect(() => {
    if (!challenge && !serverRetryUntilMs) return undefined

    const updateCountdown = () => {
      const now = Date.now()
      const expiresAt = challenge ? new Date(challenge.expiresAtUtc).getTime() : 0
      const resendAvailableAt = challenge ? new Date(challenge.resendAvailableAtUtc).getTime() : 0
      const seconds = challenge ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0
      const challengeCooldown = challenge ? Math.max(0, Math.ceil((resendAvailableAt - now) / 1000)) : 0
      const retrySeconds = serverRetryUntilMs ? Math.max(0, Math.ceil((serverRetryUntilMs - now) / 1000)) : 0
      setRemainingSeconds(seconds)
      setResendCooldownSeconds(Math.max(challengeCooldown, retrySeconds))
      if (serverRetryUntilMs && retrySeconds === 0) setServerRetryUntilMs(null)
    }

    updateCountdown()
    const interval = window.setInterval(updateCountdown, 1000)
    return () => window.clearInterval(interval)
  }, [challenge, serverRetryUntilMs])

  const requestCode = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await apiFetch('/password-resets/start', {
        method: 'POST',
        body: { email },
      })
      setServerRetryUntilMs(null)
      setChallenge(result)
      setCode('')
      setRemainingSeconds(Math.max(0, Math.ceil((new Date(result.expiresAtUtc).getTime() - Date.now()) / 1000)))
      setResendCooldownSeconds(Math.max(0, Math.ceil((new Date(result.resendAvailableAtUtc).getTime() - Date.now()) / 1000)))
      setMessage(result.message)
      setStep('code')
    } catch (requestError) {
      if (Number.isFinite(requestError.retryAfterSeconds) && requestError.retryAfterSeconds > 0) {
        setServerRetryUntilMs(Date.now() + requestError.retryAfterSeconds * 1000)
      }
      setError(requestError.message || 'Could not request a reset code. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const verifyCode = async (event) => {
    event.preventDefault()
    if (busy || remainingSeconds <= 0) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await apiFetch('/password-resets/verify', {
        method: 'POST',
        body: { requestId: challenge.requestId, code },
      })
      setMessage(result.message)
      setStep('complete')
    } catch (verifyError) {
      setError(verifyError.message || 'Could not verify the code. Request a new one and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card auth-card-single">
        <div className="auth-right">
          <div className="auth-form-wrap">
            <div className="auth-form-header">
              <img src={seal} alt="Campus seal" className="auth-seal" />
              <h2>{step === 'complete' ? 'Identity verified' : 'Reset your password'}</h2>
              <p>
                {step === 'email' && 'Enter the email address registered to your CEMS account.'}
                {step === 'code' && `Enter the 6-digit code sent to ${email}.`}
                {step === 'complete' && 'Your reset request has been sent for Super Admin approval.'}
              </p>
            </div>

            {step === 'email' && (
              <form className="auth-form" onSubmit={requestCode}>
                <div className="auth-field">
                  <label htmlFor="reset-email">Email address</label>
                  <div className="auth-input-wrap">
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      maxLength={150}
                      required
                      value={email}
                      onChange={(event) => { setEmail(event.target.value); setError('') }}
                      disabled={busy}
                    />
                  </div>
                </div>
                <p className="auth-reset-note">If an active account matches, we’ll send a one-time code that expires in 5 minutes.</p>
                {error && <p className="auth-error" role="alert">{error}</p>}
                <button type="submit" className="auth-submit" disabled={busy || !email.trim() || resendCooldownSeconds > 0}>
                  {busy ? 'Sending…' : resendCooldownSeconds > 0 ? `Wait ${formatCountdown(resendCooldownSeconds)}` : 'Send reset code'}
                </button>
                <button type="button" className="auth-reset-back" onClick={() => navigate('/login')}>Back to sign in</button>
              </form>
            )}

            {step === 'code' && (
              <form className="auth-form" onSubmit={verifyCode} noValidate>
                {message && <p className="auth-reset-note" role="status">{message}</p>}
                <div className="auth-field">
                  <label htmlFor="reset-code">6-digit verification code</label>
                  <div className="auth-input-wrap">
                    <input
                      id="reset-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      value={code}
                      onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }}
                      disabled={busy || remainingSeconds <= 0}
                    />
                  </div>
                </div>
                <p className={`auth-reset-countdown${remainingSeconds <= 0 ? ' expired' : ''}`} role="timer" aria-live="polite">
                  {remainingSeconds > 0
                    ? `Code expires in ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`
                    : 'This code has expired. Request a new one to continue.'}
                </p>
                {error && <p className="auth-error" role="alert">{error}</p>}
                {step === 'code' && remainingSeconds > 0 && (
                  <button type="submit" className="auth-submit" disabled={busy || code.length !== 6}>
                    {busy ? 'Verifying…' : 'Verify code'}
                  </button>
                )}
                <div className="auth-reset-actions">
                  <button
                    type="button"
                    className="auth-reset-back"
                    onClick={requestCode}
                    disabled={busy || resendCooldownSeconds > 0}
                  >
                    {busy
                      ? 'Sending…'
                      : resendCooldownSeconds > 0
                        ? `Resend available in ${formatCountdown(resendCooldownSeconds)}`
                        : remainingSeconds > 0
                          ? 'Send a new code'
                          : 'Request a new code'}
                  </button>
                  <button type="button" className="auth-reset-back" onClick={() => navigate('/login')}>Back to sign in</button>
                </div>
              </form>
            )}

            {step === 'complete' && (
              <div className="auth-form">
                <p className="auth-reset-success" role="status">{message}</p>
                <button type="button" className="auth-submit" onClick={() => navigate('/login')}>Back to sign in</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ForgotPassword
