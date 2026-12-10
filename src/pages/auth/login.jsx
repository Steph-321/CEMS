import { useState } from 'react'
import seal from '../../assets/campus-seal.png'
import { signInWithApi } from './localAuth.js'

function homePathFor(role) {
  return role === 'Staff' ? '/staff/dashboard' : role === 'SuperAdmin' ? '/superadmin/dashboard' : '/admin/dashboard'
}

function Login({ setPath }) {
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const navigate = (path) => {
    window.history.pushState({}, '', path)
    setPath(path)
  }

  const submit = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    const form = new FormData(event.currentTarget)
    const identifier = String(form.get('username'))
    const password = String(form.get('password'))

    if (!identifier.trim() || !password) {
      setError('Enter your username or email and your password.')
      return
    }

    // Accounts are checked only against the database, through the API.
    setIsSubmitting(true)
    try {
      const user = await signInWithApi(identifier, password)
      navigate(homePathFor(user.role))
    } catch (apiError) {
      // The API already uses one message for unknown users and wrong passwords.
      setError(apiError.message || 'Could not sign in. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        {/* ── Left panel — branding ── */}
        <div className="auth-left">
          <div className="auth-left-orb auth-left-orb-2" />

          <div className="auth-left-content">
            <img src={seal} alt="Campus seal" className="auth-seal" />
            <h1 className="auth-headline">Campus Equipment<br />Management System</h1>
            <p className="auth-desc">
              A centralized platform for managing campus equipment, maintenance requests, equipment schedules, and system users.
            </p>

            <div className="auth-features">
              <div className="auth-feature-item">
                <span className="auth-feature-dot" />
                Equipment inventory &amp; lifecycle tracking
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-dot" />
                Maintenance request management
              </div>
              <div className="auth-feature-item">
                <span className="auth-feature-dot" />
                Equipment scheduling &amp; inspections
              </div>
            </div>
          </div>
        </div>

        {/* ── Right panel — form ── */}
        <div className="auth-right">
          <div className="auth-form-wrap">
            <div className="auth-form-header">
              <h2>Welcome back</h2>
              <p>Sign in to your account to continue</p>
            </div>

            <form className="auth-form" onSubmit={submit} noValidate>
              <div className="auth-field">
                <label htmlFor="username">Username or Email</label>
                <div className="auth-input-wrap">
                  <svg className="auth-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
                  </svg>
                  <input
                    id="username"
                    name="username"
                    type="text"
                    placeholder="Enter your username or email"
                    autoComplete="username"
                    required
                    onChange={() => setError('')}
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              <div className="auth-field">
                <label htmlFor="password">Password</label>
                <div className="auth-input-wrap">
                  <svg className="auth-input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    onChange={() => setError('')}
                    disabled={isSubmitting}
                  />
                  <button
                    type="button"
                    className="auth-show-pw"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={isSubmitting}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <button type="button" className="auth-forgot-link" onClick={() => navigate('/forgot-password')}>
                Forgot Password?
              </button>

              {error && (
                <p className="auth-error" role="alert">{error}</p>
              )}

              <button type="submit" className="auth-submit" disabled={isSubmitting}>
                {isSubmitting ? 'Signing in…' : 'Sign In'}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
