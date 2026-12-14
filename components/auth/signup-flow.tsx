'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AsYouType, parsePhoneNumberFromString } from 'libphonenumber-js/min'
import { Link2 } from 'lucide-react'
import { ApiError, authAPI, isAuthenticated, saveAuth } from '@/lib/api'
import AgentAuthShell from './agent-auth-shell'
import { Field, Submit, focusField } from './agent-auth-fields'
import { EMPTY_DETAILS, useSignupState } from './signup-state'
import CountryPicker from './country-picker'
import s from './agent-auth.module.css'

const FIRST_HOME = '/manage-properties/add-properties?welcome=1'
const passwordRules = [
  { label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { label: 'A number', test: (value: string) => /[0-9]/.test(value) },
  { label: 'An uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'A special character', test: (value: string) => /[^\p{L}\p{N}\s]/u.test(value) },
]

function signupFailure(error: unknown): { field?: string; message: string; code?: string } {
  const detail = error instanceof ApiError && error.detail && typeof error.detail === 'object' ? error.detail as { code?: string; field?: string } : {}
  const code = detail.code
  if (error instanceof ApiError && (error.status === 429 || code === 'rate_limited')) return { message: 'Too many tries. Wait a minute, then resend the code.', code: 'rate_limited' }
  if (code === 'verification_expired') return { message: 'That code expired. Tap Resend code to get a new one.', code }
  if (code === 'form_code_incorrect' || (error instanceof ApiError && /invalid or expired phone verification code/i.test(error.message))) return { message: "That code didn't match. Check the latest text and try again.", code: 'form_code_incorrect' }
  if (code === 'form_identifier_exists') return { field: detail.field === 'mobile_number' ? 'mobile_number' : 'email', message: detail.field === 'mobile_number' ? 'This number is already linked to an account.' : 'An account with this email already exists. Log in instead.', code }
  if (code === 'form_password_pwned') return { field: 'password', message: 'This password has shown up in a data breach. Choose a different one.', code }
  if (code === 'form_password_validation_failed') return { field: 'password', message: 'Use at least 8 characters, a number, an uppercase letter, and a special character.', code }
  return { message: 'Something went wrong. Try again.' }
}

export default function SignupFlow({ verify = false }: { verify?: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const { details, setDetails, sentTo, setSentTo, resendAt, setResendAt, errors, setErrors } = useSignupState()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const locked = useRef(false)
  const complete = useRef(false)
  const initialErrors = useRef(errors)
  const codeInputs = useRef<(HTMLInputElement | null)[]>([])
  const phone = parsePhoneNumberFromString(details.mobile_number, details.country)
  const remaining = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const loginPath = `/login?next=${encodeURIComponent(FIRST_HOME)}`
  const breached = errors.password?.includes('data breach')

  useEffect(() => {
    if (isAuthenticated()) { router.replace(FIRST_HOME); return }
    if (verify && !sentTo && !complete.current) router.replace('/sign-up')
    else if (verify) codeInputs.current[0]?.focus()
  }, [verify, sentTo, router])
  useEffect(() => {
    if (!verify && Object.keys(initialErrors.current).length) focusField(Object.keys(initialErrors.current)[0])
  }, [verify])
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (verify && !busy && error) codeInputs.current[0]?.focus()
  }, [verify, busy, error])
  useEffect(() => {
    if (params.get('next')?.startsWith('/broker/invitation')) router.replace('/signup?next=%2Fbroker%2Finvitation')
  }, [params, router])

  function fail(fields: Record<string, string>) {
    setErrors(fields)
    focusField(Object.keys(fields)[0])
  }
  function update(field: keyof typeof details, value: string | boolean) {
    setDetails(previous => ({ ...previous, [field]: value }))
    setErrors(previous => { const next = { ...previous }; delete next[field]; return next })
    setError('')
  }
  async function sendCode(number: string) {
    const response = await authAPI.sendPreRegisterOTP({ phone: number })
    if (!response.success) throw new Error('Verification unavailable')
    setSentTo(number)
    setResendAt(Date.now() + 45000)
    setNow(Date.now())
  }
  async function continueSignup(event: React.FormEvent) {
    event.preventDefault()
    if (locked.current) return
    const invalid: Record<string, string> = {}
    if (!details.first_name.trim()) invalid.first_name = 'Enter your first name.'
    if (!details.last_name.trim()) invalid.last_name = 'Enter your last name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) invalid.email = 'Enter a valid work email.'
    if (!phone?.isValid() || phone.country !== details.country) invalid.mobile_number = 'Enter a valid number for the selected country.'
    if (!passwordRules.every(rule => rule.test(details.password))) invalid.password = 'Meet all the password requirements below.'
    if (!details.agreed) invalid.agreed = 'Agree to the Terms and Privacy Policy to continue.'
    setError(''); setNotice('')
    if (Object.keys(invalid).length) { fail(invalid); return }
    setErrors({})
    locked.current = true; setBusy(true)
    try {
      if (sentTo !== phone!.number || remaining === 0) await sendCode(phone!.number)
      router.push('/sign-up/verify')
    } catch (failure) { setError(signupFailure(failure).message) }
    finally { locked.current = false; setBusy(false) }
  }
  async function verifyCode(code: string) {
    if (locked.current || complete.current || !/^\d{6}$/.test(code) || !sentTo) return
    locked.current = true; setBusy(true); setError(''); setNotice('')
    try {
      const result = await authAPI.signup({ first_name: details.first_name.trim(), last_name: details.last_name.trim(), email: details.email.trim(), mobile_number: sentTo, password: details.password, phone_otp: code })
      if (!result.success) throw new Error('Signup failed')
      complete.current = true
      try {
        const session = await authAPI.login({ email: details.email.trim(), password: details.password })
        if (!session.success) throw new Error('Login failed')
        saveAuth(session, false)
        setDetails(EMPTY_DETAILS); setSentTo(''); setErrors({})
        router.replace(FIRST_HOME)
      } catch {
        setDetails(EMPTY_DETAILS); setSentTo(''); setErrors({})
        router.replace(`${loginPath}&created=1`)
      }
    } catch (failure) {
      const problem = signupFailure(failure)
      if (problem.field) {
        setSentTo('')
        setErrors({ [problem.field]: problem.message })
        router.replace('/sign-up')
      } else {
        setError(problem.message)
        setDigits(Array(6).fill(''))
        codeInputs.current[0]?.focus()
        if (problem.code === 'verification_expired') setResendAt(0)
        if (problem.code === 'rate_limited') { setResendAt(Date.now() + 60000); setNow(Date.now()) }
      }
    } finally { locked.current = false; setBusy(false) }
  }
  function enterCode(index: number, input: string) {
    const value = input.replace(/\D/g, '')
    const next = [...digits]
    const start = value.length === 6 ? 0 : index
    if (!value) next[index] = ''
    else value.slice(0, 6 - start).split('').forEach((digit, offset) => { next[start + offset] = digit })
    setDigits(next); setError('')
    codeInputs.current[Math.min(start + value.length, 5)]?.focus()
    if (next.every(Boolean)) void verifyCode(next.join(''))
  }
  async function resend() {
    if (locked.current || remaining > 0) return
    locked.current = true; setBusy(true); setError('')
    try { await sendCode(sentTo); setDigits(Array(6).fill('')); setNotice('A new code has been sent.'); codeInputs.current[0]?.focus() }
    catch (failure) { const problem = signupFailure(failure); setError(problem.message); if (problem.code === 'rate_limited') { setResendAt(Date.now() + 60000); setNow(Date.now()) } }
    finally { locked.current = false; setBusy(false) }
  }
  function legal(label: string, url: string | undefined) {
    return url && /^https?:\/\//.test(url) ? <a className={s.link} href={url} target="_blank" rel="noreferrer">{label}</a> : <button type="button" className={s.link} onClick={() => setNotice(`${label} is not published here yet. Contact your Viano support representative for a copy.`)}>{label}</button>
  }
  if (verify && !sentTo) return <AgentAuthShell signup><p role="status">Returning to your details…</p></AgentAuthShell>

  return <AgentAuthShell signup>
    <ol className={s.progress} aria-label="Account setup progress">{['Your details', 'Verify', 'First home'].map((label, index) => <li key={label} aria-current={index === (verify ? 1 : 0) ? 'step' : undefined} data-complete={verify && index === 0}><span aria-hidden="true" />{verify && index === 0 ? '✓' : index + 1} · {label}</li>)}</ol>
    <header><h1>{verify ? 'Check your phone' : 'Create your account'}</h1><p className={s.subtitle}>{verify ? <>We texted a 6-digit code to <strong>{phone?.formatInternational() || sentTo}</strong>.</> : 'Free for your first 2 homes. No card needed.'}</p>{verify && <Link href="/sign-up" className={`${s.link} ${s.changeNumber}`} aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }}>Change number</Link>}</header>
    {!verify && <nav className={`${s.tabs} ${s.signupTabs}`} aria-label="Account type"><Link href="/sign-up" aria-current="page">Agent</Link><Link href="/broker/signup">Brokerage</Link></nav>}
    <form className={s.form} noValidate onSubmit={verify ? event => { event.preventDefault(); void verifyCode(digits.join('')) } : continueSignup}>
      {verify ? <>
        <fieldset className={s.otpField}><legend>Text message code</legend><div className={s.otpBoxes}>{digits.map((digit, index) => <input key={index} ref={element => { codeInputs.current[index] = element }} className={s.otpDigit} aria-label={`Text message code digit ${index + 1}`} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} type="text" value={digit} disabled={busy} aria-invalid={!!error} aria-describedby={error ? 'signup-error' : undefined} onChange={event => enterCode(index, event.target.value)} onFocus={event => event.target.select()} onPaste={event => { event.preventDefault(); enterCode(index, event.clipboardData.getData('text')) }} onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); codeInputs.current[Math.max(0, Math.min(5, index + (event.key === 'ArrowLeft' ? -1 : 1)))]?.focus() }
          if (event.key === 'Backspace' && !digit && index > 0) { event.preventDefault(); codeInputs.current[index - 1]?.focus() }
        }} />)}</div></fieldset>
        <div className={s.resendRow}><span>Didn&apos;t get it?</span><button type="button" className={s.link} disabled={busy || remaining > 0} onClick={resend}>{remaining > 0 ? `Resend code in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : 'Resend code'}</button></div>
      </> : <>
        <div className={s.names}><Field id="first_name" label="First name" autoComplete="given-name" value={details.first_name} onChange={event => update('first_name', event.target.value)} error={errors.first_name} disabled={busy} /><Field id="last_name" label="Last name" autoComplete="family-name" value={details.last_name} onChange={event => update('last_name', event.target.value)} error={errors.last_name} disabled={busy} /></div>
        <Field id="email" label="Work email" type="email" autoComplete="email" placeholder="you@brokerage.com" value={details.email} onChange={event => update('email', event.target.value)} error={errors.email} disabled={busy} />
        {errors.email?.includes('already exists') && <Link className={s.link} href={loginPath}>Log in instead</Link>}
        <div className={s.field}><label htmlFor="mobile_number">Mobile number</label><div className={s.phoneControl} data-invalid={!!errors.mobile_number}><CountryPicker value={details.country} disabled={busy} onChange={country => { setDetails(previous => ({ ...previous, country, mobile_number: '' })); setErrors(previous => { const next = { ...previous }; delete next.mobile_number; return next }) }} /><input id="mobile_number" type="tel" inputMode="tel" autoComplete="tel-national" placeholder={details.country === 'US' ? '(727) 555-0123' : 'Phone number'} value={details.mobile_number} disabled={busy} aria-invalid={!!errors.mobile_number} aria-describedby={`phone-hint${errors.mobile_number ? ' phone-error' : ''}`} onChange={event => { const raw = event.target.value; const value = raw.length < details.mobile_number.length ? raw : new AsYouType(details.country).input(raw); update('mobile_number', value) }} /></div><p id="phone-hint" className={s.hint}>We&apos;ll text a 6-digit code to confirm it. Text alerts stay off until you turn them on.</p>{errors.mobile_number && <p id="phone-error" className={s.fieldError}>{errors.mobile_number}</p>}</div>
        <Field id="password" label="Password" type="password" autoComplete="new-password" value={details.password} onChange={event => update('password', event.target.value)} error={errors.password} aria-describedby="password-rules" disabled={busy} />
        <ul id="password-rules" className={s.passwordRules}>{passwordRules.map(rule => <li key={rule.label} data-met={rule.test(details.password)}><span aria-hidden="true">{rule.test(details.password) ? '✓' : '○'}</span><span className={s.srOnly}>{rule.test(details.password) ? 'Met: ' : 'Not met: '}</span>{rule.label}</li>)}<li data-failed={!!breached}><span aria-hidden="true">{breached ? '✕' : '○'}</span>Not a common password<span className={s.srOnly}>{breached ? ': rejected' : ': checked on submission'}</span></li></ul>
        <div><div className={s.agreement}><input id="agreed" type="checkbox" checked={details.agreed} onChange={event => update('agreed', event.target.checked)} disabled={busy} aria-invalid={!!errors.agreed} aria-describedby={errors.agreed ? 'agreed-error' : undefined} /><div><label htmlFor="agreed">I agree to the </label>{legal('Terms', process.env.NEXT_PUBLIC_TERMS_URL)} and {legal('Privacy Policy', process.env.NEXT_PUBLIC_PRIVACY_URL)}.</div></div>{errors.agreed && <p id="agreed-error" className={s.fieldError}>{errors.agreed}</p>}</div>
      </>}
      {notice && <p role="status" className={s.notice}>{notice}</p>}
      {error && <p id="signup-error" className={s.error} role="alert">{error}</p>}
      <Submit busy={busy} disabled={verify && !digits.every(Boolean)}>{verify ? busy ? 'Verifying…' : 'Verify and create account' : busy ? 'Creating account…' : 'Continue'}</Submit>
      {!verify && <p className={s.inviteNote}><Link2 size={18} aria-hidden="true" /><span>Invited by your brokerage? Open the invite link they sent you so you join their team.</span></p>}
    </form>
    {verify ? <Link href="/sign-up" className={`${s.footer} ${s.link}`} aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }}>‹ Back to your details</Link> : <p className={s.footer}>Already have an account? <Link href={loginPath} className={s.link}>Log in</Link></p>}
  </AgentAuthShell>
}
