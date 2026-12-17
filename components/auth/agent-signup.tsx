'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ApiError, authAPI, isAuthenticated, safeNextPath } from '@/lib/api'
import AgentAuthShell from './agent-auth-shell'
import { Field, Submit, focusField } from './agent-auth-fields'
import s from './agent-auth.module.css'

type Details = { first_name: string; last_name: string; email: string; username: string; mobile_number: string; password: string }
const initial: Details = { first_name: '', last_name: '', email: '', username: '', mobile_number: '', password: '' }
function phoneNumber(value: string) {
  const digits = value.replace(/\D/g, '')
  if (value.trim().startsWith('+')) return `+${digits}`
  return digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith('1') ? `+${digits}` : ''
}

function signupError(error: unknown) {
  if (!(error instanceof ApiError)) return 'We couldn’t connect. Please try again.'
  const message = error.message.toLowerCase()
  if (/email|username/.test(message) && /already|unique|taken|exists|in use/.test(message)) return 'That email or username is already in use. Try logging in or use different details.'
  if (message.includes('password')) return 'That password wasn’t accepted. Use at least 8 characters and avoid common or compromised passwords.'
  if (message.includes('verification') || message.includes('otp')) return 'That code is wrong or has expired. Request new codes and try again.'
  return 'We couldn’t create your account. Check your details and try again.'
}

export default function AgentSignup() {
  const router = useRouter()
  const params = useSearchParams()
  const next = safeNextPath(params.get('next')) ?? '/dashboard'
  const loginPath = `/login?next=${encodeURIComponent(next)}`
  const [details, setDetails] = useState<Details>(initial)
  const [verify, setVerify] = useState(false)
  const [emailEnabled, setEmailEnabled] = useState(false)
  const [codes, setCodes] = useState({ phone_otp: '', email_otp: '' })
  const [cooldown, setCooldown] = useState({ phone: 0, email: 0 })
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const [legalNotice, setLegalNotice] = useState('')
  const requireEmail = next.split('?')[0] === '/broker/invitation'
  useEffect(() => { if (isAuthenticated()) router.replace(next) }, [router, next])
  useEffect(() => {
    const timer = setInterval(() => setCooldown(value => ({ phone: Math.max(0, value.phone - 1), email: Math.max(0, value.email - 1) })), 1000)
    return () => clearInterval(timer)
  }, [])

  function fail(fields: Record<string, string>, message = 'Check the highlighted fields.') {
    setInvalid(fields); setError(message); focusField(Object.keys(fields)[0])
  }
  function validate() {
    const fields: Record<string, string> = {}
    if (!details.first_name.trim()) fields.first_name = 'Enter your first name.'
    if (!details.last_name.trim()) fields.last_name = 'Enter your last name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) fields.email = 'Enter a valid email address.'
    if (!/^[\p{L}\p{N}_-]{3,}$/u.test(details.username.trim())) fields.username = 'Use at least 3 letters, numbers, hyphens, or underscores.'
    if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber(details.mobile_number))) fields.mobile_number = 'Enter a 10-digit US number or include your country code, such as +44.'
    if (details.password.length < 8) fields.password = 'Password must be at least 8 characters long.'
    return fields
  }
  async function send(channel: 'phone' | 'email') {
    const result = await authAPI.sendPreRegisterOTP(channel === 'phone' ? { phone: phoneNumber(details.mobile_number) } : { email: details.email.trim() })
    if (result.success) setCooldown(value => ({ ...value, [channel]: 30 }))
    return result.success
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (locked.current) return
    setError(''); setInvalid({}); setNotice('')
    const fields = verify ? {
      ...(!/^\d{6}$/.test(codes.phone_otp) ? { phone_otp: 'Enter the 6-digit SMS code.' } : {}),
      ...(emailEnabled && !/^\d{6}$/.test(codes.email_otp) ? { email_otp: 'Enter the 6-digit email code.' } : {}),
    } : validate()
    if (Object.keys(fields).length) { fail(fields); return }
    locked.current = true; setBusy(true)
    try {
      if (!verify) {
        if (cooldown.phone > 0 || cooldown.email > 0) { setError('Please wait for the resend cooldown before requesting new codes.'); return }
        if (!await send('phone')) throw new Error('SMS unavailable')
        const available = await send('email')
        setEmailEnabled(available)
        if (!available && requireEmail) { setError('Email verification is required to join a brokerage, but is currently unavailable. Please try again later.'); return }
        setCodes({ phone_otp: '', email_otp: '' }); setVerify(true); focusField('phone_otp')
      } else {
        const result = await authAPI.signup({ ...details, first_name: details.first_name.trim(), last_name: details.last_name.trim(), email: details.email.trim(), username: details.username.trim(), mobile_number: phoneNumber(details.mobile_number), phone_otp: codes.phone_otp, ...(emailEnabled ? { email_otp: codes.email_otp } : {}) })
        if (!result.success) throw new Error('Signup failed')
        setDetails(initial); setCodes({ phone_otp: '', email_otp: '' })
        router.replace(`${loginPath}&created=1`)
      }
    } catch (error) {
      if (verify) {
        const message = signupError(error)
        const raw = error instanceof Error ? error.message.toLowerCase() : ''
        if (/verification|otp/.test(raw)) {
          const field = raw.includes('email') ? 'email_otp' : 'phone_otp'
          setCodes({ phone_otp: '', email_otp: '' }); fail({ [field]: 'Request a new code and try again.' }, message)
        } else {
          setVerify(false)
          const field = raw.includes('password') ? 'password' : 'email'
          fail({ [field]: message }, message)
        }
      } else { setError('We couldn’t send your verification codes. Please try again.'); focusField('mobile_number') }
    } finally { locked.current = false; setBusy(false) }
  }
  async function resend(channel: 'phone' | 'email') {
    if (locked.current || cooldown[channel]) return
    locked.current = true; setBusy(true); setError(''); setNotice('')
    try {
      if (!await send(channel)) throw new Error('Unavailable')
      const field = channel === 'phone' ? 'phone_otp' : 'email_otp'
      setCodes(value => ({ ...value, [field]: '' })); setInvalid({}); setNotice(`A new ${channel === 'phone' ? 'SMS' : 'email'} code has been sent.`); focusField(field)
    } catch { setError('We couldn’t send a new code. Please try again.') }
    finally { locked.current = false; setBusy(false) }
  }
  function field(id: keyof Details, label: string, autoComplete: string, type = 'text', placeholder?: string, hint?: string) {
    return <Field id={id} label={label} autoComplete={autoComplete} type={type} placeholder={placeholder} hint={hint} value={details[id]} onChange={event => setDetails(value => ({ ...value, [id]: event.target.value }))} error={invalid[id]} disabled={busy} />
  }
  function legal(label: string, url: string | undefined) {
    return url && /^https?:\/\//.test(url) ? <a className={s.link} href={url} target="_blank" rel="noreferrer">{label}</a> : <button type="button" className={s.link} onClick={() => setLegalNotice(`${label} is not available here yet. Please contact your Viano support representative for a copy.`)}>{label}</button>
  }
  return <AgentAuthShell><header><h1>{verify ? 'Enter your code' : 'Create an account'}</h1><p className={s.subtitle}>{verify ? `We sent a 6-digit code to ${details.mobile_number}${emailEnabled ? ` and a separate code to ${details.email}` : ''}.` : 'Start keeping in touch with your past clients.'}</p></header>
    {error && <div role="alert" className={s.error}>{error}</div>}{notice && <p role="status" className={s.notice}>{notice}</p>}
    <form className={s.form} noValidate onSubmit={submit}>
      {verify ? <>
        <Field id="phone_otp" label="SMS code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codes.phone_otp} onChange={event => setCodes(value => ({ ...value, phone_otp: event.target.value.replace(/\D/g, '').slice(0, 6) }))} error={invalid.phone_otp} disabled={busy} />
        <button type="button" className={`${s.link} ${s.resend}`} disabled={busy || cooldown.phone > 0} onClick={() => resend('phone')}>{cooldown.phone ? `Send a new SMS code in ${cooldown.phone}s` : 'Send a new SMS code'}</button>
        {emailEnabled && <><Field id="email_otp" label="Email code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codes.email_otp} onChange={event => setCodes(value => ({ ...value, email_otp: event.target.value.replace(/\D/g, '').slice(0, 6) }))} error={invalid.email_otp} disabled={busy} /><button type="button" className={`${s.link} ${s.resend}`} disabled={busy || cooldown.email > 0} onClick={() => resend('email')}>{cooldown.email ? `Send a new email code in ${cooldown.email}s` : 'Send a new email code'}</button></>}
        <Submit busy={busy}>{busy ? 'Verifying…' : 'Verify'}</Submit><button type="button" className={s.link} disabled={busy} onClick={() => { setVerify(false); setError(''); setInvalid({}); focusField('first_name') }}>Back to your details</button>
      </> : <>
        <div className={s.names}>{field('first_name', 'First name', 'given-name')}{field('last_name', 'Last name', 'family-name')}</div>
        {field('email', 'Email', 'email', 'email', 'you@brokerage.com')}
        {field('username', 'Username', 'username', 'text', 'Your username')}
        {field('mobile_number', 'Mobile number', 'tel', 'tel', '(727) 000-0000', 'For your verification code. Outside the US, include your country code.')}
        {field('password', 'Password', 'new-password', 'password', undefined, 'At least 8 characters. Common or compromised passwords may be rejected.')}
        <p className={s.terms}>By creating an account you agree to the {legal('Terms', process.env.NEXT_PUBLIC_TERMS_URL)} and {legal('Privacy Policy', process.env.NEXT_PUBLIC_PRIVACY_URL)}.</p>
        {legalNotice && <p className={s.notice} role="status">{legalNotice}</p>}
        <Submit busy={busy}>{busy ? 'Sending codes…' : 'Create account'}</Submit>
        {(cooldown.phone > 0 || cooldown.email > 0) && <p className={s.hint}>You can request new codes in {Math.max(cooldown.phone, cooldown.email)}s.</p>}
      </>}
    </form><p className={s.footer}>Already have an account? <Link className={s.link} href={loginPath}>Log in</Link></p>{!verify && <p className={s.footer}>Signing up a whole team? <Link className={s.link} href="/broker/signup">Register your company</Link></p>}
  </AgentAuthShell>
}
