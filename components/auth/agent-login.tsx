'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ApiError, authAPI, flushPendingSmsConsent, isAuthenticated, safeNextPath, saveAuth } from '@/lib/api'
import AgentAuthShell from './agent-auth-shell'
import { Field, Submit, focusField } from './agent-auth-fields'
import s from './agent-auth.module.css'

export default function AgentLogin({ brokerage = false }: { brokerage?: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const next = safeNextPath(params.get('next')) ?? (brokerage ? '/broker' : '/dashboard')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<Record<string, string>>({})
  useEffect(() => { if (isAuthenticated()) router.replace(next) }, [router, next])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    const fields: Record<string, string> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fields.email = 'Enter a valid email address.'
    if (!password) fields.password = 'Enter your password.'
    setInvalid(fields); setError('')
    if (Object.keys(fields).length) { setError('Check the highlighted fields.'); focusField(Object.keys(fields)[0]); return }
    inFlight.current = true; setBusy(true)
    try {
      const result = await (brokerage ? authAPI.brokerageLogin : authAPI.login)({ email: email.trim(), password })
      if (!result.success) throw new ApiError('Invalid credentials', 401, null)
      saveAuth(result, remember)
      void flushPendingSmsConsent(result.email)
      router.replace(next)
    } catch (error) {
      setPassword('')
      setError(error instanceof ApiError && [400, 401, 404].includes(error.status) ? 'That email or password is wrong.' : 'We couldn’t log you in. Please try again.')
      focusField('password')
    } finally { inFlight.current = false; setBusy(false) }
  }
  return <AgentAuthShell><header><span className={s.eyebrow}>YOUR NEXT CONNECTION STARTS HERE</span><h1>{brokerage ? 'Brokerage login' : 'Log in'}</h1><p className={s.subtitle}>{brokerage ? 'Welcome back. Bring your team and portfolio together.' : 'Welcome back. Log in to see today\'s outreach.'}</p></header>
    <nav className={s.tabs} aria-label="Account type"><Link href="/login" aria-current={!brokerage ? 'page' : undefined}>Agent</Link><Link href="/broker/login" aria-current={brokerage ? 'page' : undefined}>Brokerage</Link></nav>
    {params.get('created') === '1' && <p className={s.notice} role="status">Your account is ready. Log in to get started.</p>}
    {error && <div role="alert" className={s.error}>{error}</div>}
    <form className={s.form} noValidate onSubmit={submit}>
      <Field id="email" label="Email" type="email" autoComplete="email" placeholder="you@brokerage.com" value={email} onChange={event => setEmail(event.target.value)} error={invalid.email} disabled={busy} />
      <Field id="password" label="Password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} error={invalid.password} disabled={busy} labelAction={<Link className={s.link} href={brokerage ? '/forgot-password?account=broker' : '/forgot-password'}><span className={s.longForgot}>Forgot password?</span><span className={s.shortForgot}>Forgot?</span></Link>} />
      <label className={s.checkbox}><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} disabled={busy} />Keep me logged in</label>
      <Submit busy={busy}>{busy ? 'Logging in…' : 'Log in'}</Submit>
    </form><p className={s.footer}>New to Viano? <Link className={s.link} href={brokerage ? '/broker/signup' : `/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></p>
    {brokerage && <p className={s.footer}><Link className={s.link} href="/broker/register">Register a company with an existing account</Link></p>}
  </AgentAuthShell>
}
