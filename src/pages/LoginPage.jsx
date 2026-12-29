import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, ScanFace, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { getApiErrorMessage } from '../services/api'

export default function LoginPage() {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try { await login(email.trim(), password); navigate('/', { replace: true }) }
    catch (requestError) { setError(getApiErrorMessage(requestError)) }
    finally { setSubmitting(false) }
  }

  return <main className="login-page"><div className="login-card">
    <div className="login-brand"><span><ScanFace size={21} /></span><strong>smart<span>face</span></strong></div>
    <div className="login-icon"><ShieldCheck size={23} /></div>
    <p className="login-eyebrow">ADMIN WORKSPACE</p>
    <h1>Welcome back</h1>
    <p className="login-description">Sign in with your SmartFace administrator account.</p>
    <form className="login-form" onSubmit={handleSubmit}>
      <label>Email address<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>Password<span className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="login-preview-button" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'} {!submitting && <ArrowRight size={16} />}</button>
    </form>
    <span className="login-footnote">Secure workforce management, made clear.</span>
  </div></main>
}
