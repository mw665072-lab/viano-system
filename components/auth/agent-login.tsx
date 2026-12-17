'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ApiError, authAPI, flushPendingSmsConsent, isAuthenticated, safeNextPath, saveAuth } from '@/lib/api'
import { brokerAPI } from '@/lib/brokerages'
import { BROKER_ADMIN_ERROR, brokerageErrorCode } from '@/components/broker/broker-copy'
import AgentAuthShell from './agent-auth-shell'
import { Field, Submit, focusField } from './agent-auth-fields'
import s from './agent-auth.module.css'

export default function AgentLogin({ brokerage = false }: { brokerage?: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const requestedNext = safeNextPath(params.get('next'))
  const next = requestedNext ?? '/dashboard'
  const nextPath = requestedNext?.split(/[?#]/, 1)[0]
  const brokerNext = requestedNext && (nextPath === '/broker' || nextPath?.startsWith('/broker/')) ? requestedNext : '/broker'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const [accessError, setAccessError] = useState(false)
  const [brokerLoginRequired, setBrokerLoginRequired] = useState(false)
  const deniedByRoute = brokerage && params.get('access') === 'denied'
  const denied = accessError || deniedByRoute
  const [invalid, setInvalid] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!isAuthenticated()) return
    if (deniedByRoute) return
    let live = true
    brokerAPI.me().then(({ membership }) => {
      if (!live || inFlight.current) return
      if (membership?.can_manage) router.replace(brokerNext)
      else if (brokerage) setAccessError(true)
      else router.replace(next)
    }).catch(() => {
      if (live && !inFlight.current) setError('Could not check brokerage access. Try again.')
    })
    return () => { live = false }
  }, [brokerage, brokerNext, deniedByRoute, next, router])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    const fields: Record<string, string> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fields.email = 'Enter a valid email address.'
    if (!password) fields.password = 'Enter your password.'
    setInvalid(fields); setError(''); setBrokerLoginRequired(false); setAccessError(false)
    if (Object.keys(fields).length) { setError('Check the highlighted fields.'); focusField(Object.keys(fields)[0]); return }
    inFlight.current = true; setBusy(true)
    try {
      const result = await (brokerage ? authAPI.brokerageLogin : authAPI.login)({ email: email.trim(), password })
      if (!result.success) throw new ApiError('Invalid credentials', 401, null)
      saveAuth(result, remember)
      void flushPendingSmsConsent(result.email)
      router.replace(brokerage ? brokerNext : next)
    } catch (error) {
      setPassword('')
      if (!brokerage && brokerageErrorCode(error) === 'brokerage_login_required') setBrokerLoginRequired(true)
      else if (brokerage && error instanceof ApiError && error.status === 403) setAccessError(true)
      else setError(error instanceof ApiError && [400, 401, 404].includes(error.status) ? 'That email or password is wrong.' : 'We couldn’t log you in. Please try again.')
      focusField('password')
    } finally { inFlight.current = false; setBusy(false) }
  }
  return <AgentAuthShell brokerage={brokerage ? {
    headline: 'Run your whole team in Viano.',
    description: 'Invite your agents, see every home they care for, and keep client relationships with the company.',
  } : undefined}><header>{!brokerage && <span className={s.eyebrow}>YOUR NEXT CONNECTION STARTS HERE</span>}<h1>{brokerage ? 'Brokerage login' : 'Log in'}</h1>{!brokerage && <p className={s.subtitle}>Welcome back. Log in to see today&apos;s outreach.</p>}</header>
    <nav className={s.tabs} aria-label="Account type"><Link href="/login" aria-current={!brokerage ? 'page' : undefined}>Agent</Link><Link href="/broker/login" aria-current={brokerage ? 'page' : undefined}>Brokerage</Link></nav>
    {params.get('created') === '1' && <p className={s.notice} role="status">Your account is ready. Log in to get started.</p>}
    {denied && <div role="alert" className={s.error}>{BROKER_ADMIN_ERROR} Use <Link href="/login" className={s.link}>agent login</Link> or <Link href="/broker/register" className={s.link}>register a brokerage with your existing account</Link>.</div>}
    {brokerLoginRequired && <div role="alert" className={s.error}>This is a brokerage administrator account. Please sign in through <Link href="/broker/login" className={s.link}>Brokerage login</Link>.</div>}
    {error && <div role="alert" className={s.error}>{error}</div>}
    <form className={s.form} noValidate onSubmit={submit}>
      <Field id="email" label="Email" type="email" autoComplete="email" placeholder="you@brokerage.com" value={email} onChange={event => setEmail(event.target.value)} error={invalid.email} disabled={busy} />
      <Field id="password" label="Password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} error={invalid.password} disabled={busy} labelAction={<Link className={s.link} href={brokerage ? '/forgot-password?account=broker' : '/forgot-password'}><span className={s.longForgot}>Forgot password?</span><span className={s.shortForgot}>Forgot?</span></Link>} />
      <label className={s.checkbox}><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} disabled={busy} />Keep me logged in</label>
      <Submit busy={busy}>{busy ? 'Logging in…' : 'Log in'}</Submit>
    </form>
    {brokerage ? <p className={s.footer}>New company? <Link className={s.link} href="/broker/signup">Register your company</Link></p> : <p className={s.footer}>New to Viano? <Link className={s.link} href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></p>}
  </AgentAuthShell>
}
