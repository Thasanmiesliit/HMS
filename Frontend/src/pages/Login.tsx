import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { Icon } from '../components/Icon'
import { reveal } from '../lib/motion'

// the heartbeat line from the design: it is drawn dim, and a bright pulse travels along it
const ECG = 'M0 221 H164 L177 166 L192 221 H276 L297 264 L322 0 L345 382 L361 221 H448 L473 156 L497 221 H628 L646 183 L665 221 H861'

export default function Login() {
  const { user, ready, login } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const page = useRef<HTMLDivElement>(null)
  const from = (loc.state as { from?: string } | null)?.from

  useEffect(() => {
    if (!page.current) return
    reveal(page.current.querySelectorAll('[data-in]'))
  }, [])

  if (ready && user) return <Navigate to={from && from !== '/login' ? from : '/dashboard'} replace />

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (busy) return
    if (!username.trim() || !password) { setError('Enter your username or email and your password.'); return }
    setBusy(true)
    setError('')
    try {
      await login(username.trim(), password)
      nav(from && from !== '/login' ? from : '/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <div className="lgn" ref={page}>
      <section className="lgn-left" aria-label="ABC Hospital">
        <div className="lgn-brand" data-in>
          <span className="lgn-logo" aria-hidden="true">
            <svg viewBox="0 0 54 53"><path d="M19 4h16v15h15v15H35v15H19V34H4V19h15z" fill="#fff" /></svg>
          </span>
          <div><b>ABC Hospital</b><small>Hospital Management System</small></div>
        </div>
        <h2 className="lgn-h1" data-in>One Secure portal for,</h2>
        <p className="lgn-teal" data-in>admissions, records, pharmacy and billing.</p>
        <p className="lgn-h2" data-in>Every heartbeat of the hospital, in sync</p>
        <svg className="lgn-ecg" viewBox="0 0 861 382" preserveAspectRatio="none" aria-hidden="true">
          <path className="lgn-ecg-base" d={ECG} vectorEffect="non-scaling-stroke" />
          <path className="lgn-ecg-pulse" d={ECG} pathLength={1} vectorEffect="non-scaling-stroke" />
        </svg>
      </section>

      <section className="lgn-right">
        <form className="lgn-form" onSubmit={submit} noValidate>
          <h1 data-in>Welcome back</h1>
          <div className="lgn-field" data-in>
            <label htmlFor="lgn-user">Username / Email</label>
            <div className="lgn-input">
              <Icon name="user" size={16} />
              <input id="lgn-user" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="admin@hospital.com"
                value={username} onChange={(e) => setUsername(e.target.value)} maxLength={120} autoFocus aria-invalid={!!error} />
            </div>
          </div>
          <div className="lgn-field" data-in>
            <label htmlFor="lgn-pass">Password</label>
            <div className="lgn-input">
              <Icon name="lock" size={16} />
              <input id="lgn-pass" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password"
                value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} aria-invalid={!!error} />
              <button type="button" className="lgn-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                <Icon name={show ? 'eye' : 'eyeoff'} size={16} />
              </button>
            </div>
          </div>
          {error && <p className="lgn-err" role="alert"><Icon name="warn" size={16} />{error}</p>}
          <button className="lgn-btn" type="submit" disabled={busy} data-in>{busy ? 'Signing in…' : <>Sign in <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></>}</button>
        </form>
      </section>
    </div>
  )
}
