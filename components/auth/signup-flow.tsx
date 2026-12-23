'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { parsePhoneNumberFromString } from 'libphonenumber-js/min'
import { Link2 } from 'lucide-react'
import { authAPI, isAuthenticated, saveAuth } from '@/lib/api'
import AgentAuthShell from './agent-auth-shell'
import { Field, Submit, focusField } from './agent-auth-fields'
import { EMPTY_DETAILS, useSignupState } from './signup-state'
import { CodeBoxes, PasswordChecklist, ResendCode, SignupAgreement, SignupPhone, SignupProgress, useResendClock } from './signup-fields'
import { passwordRules, signupFailure } from './signup-validation'
import s from './agent-auth.module.css'

const FIRST_HOME = '/manage-properties/add-properties?welcome=1'
export default function SignupFlow({ verify = false }: { verify?: boolean }) {
  const router = useRouter()
  const params = useSearchParams()
  const { details, setDetails, sentTo, setSentTo, resendAt, setResendAt, errors, setErrors } = useSignupState()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [remaining, resetClock] = useResendClock(resendAt)
  const locked = useRef(false)
  const complete = useRef(false)
  const initialErrors = useRef(errors)
  const phone = parsePhoneNumberFromString(details.mobile_number, details.country)
  const loginPath = `/login?next=${encodeURIComponent(FIRST_HOME)}`
  const breached = errors.password?.includes('data breach')

  useEffect(() => {
    if (isAuthenticated()) { router.replace(FIRST_HOME); return }
    if (verify && !sentTo && !complete.current) router.replace('/sign-up')
    else if (verify) focusField('agent-code-1')
  }, [verify, sentTo, router])
  useEffect(() => {
    if (!verify && Object.keys(initialErrors.current).length) focusField(Object.keys(initialErrors.current)[0])
  }, [verify])
  useEffect(() => {
    if (verify && !busy && error) focusField('agent-code-1')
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
    resetClock()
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
        focusField('agent-code-1')
        if (problem.code === 'verification_expired') setResendAt(0)
        if (problem.code === 'rate_limited') { setResendAt(Date.now() + 60000); resetClock() }
      }
    } finally { locked.current = false; setBusy(false) }
  }
  async function resend() {
    if (locked.current || remaining > 0) return
    locked.current = true; setBusy(true); setError('')
    try { await sendCode(sentTo); setDigits(Array(6).fill('')); setNotice('A new code has been sent.'); focusField('agent-code-1') }
    catch (failure) { const problem = signupFailure(failure); setError(problem.message); if (problem.code === 'rate_limited') { setResendAt(Date.now() + 60000); resetClock() } }
    finally { locked.current = false; setBusy(false) }
  }
  if (verify && !sentTo) return <AgentAuthShell signup><p role="status">Returning to your details…</p></AgentAuthShell>

  return <AgentAuthShell signup>
    <SignupProgress labels={['Your details', 'Verify', 'First home']} step={verify ? 2 : 1} />
    <header><h1>{verify ? 'Check your phone' : 'Create your account'}</h1><p className={s.subtitle}>{verify ? <>We texted a 6-digit code to <strong>{phone?.formatInternational() || sentTo}</strong>.</> : 'Free for your first 2 homes. No card needed.'}</p>{verify && <Link href="/sign-up" className={`${s.link} ${s.changeNumber}`} aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }}>Change number</Link>}</header>
    {!verify && <nav className={`${s.tabs} ${s.signupTabs}`} aria-label="Account type"><Link href="/sign-up" aria-current="page">Agent</Link><Link href="/broker/signup">Brokerage</Link></nav>}
    <form method="post" className={s.form} noValidate onSubmit={verify ? event => { event.preventDefault(); void verifyCode(digits.join('')) } : continueSignup}>
      {verify ? <>
        <CodeBoxes id="agent-code" label="Text message code" digits={digits} disabled={busy} errorId={error ? 'signup-error' : undefined} onChange={next => {
          setDigits(next)
          setError('')
          if (next.every(Boolean)) void verifyCode(next.join(''))
        }} />
        <ResendCode remaining={remaining} disabled={busy} onResend={resend} />
      </> : <>
        <div className={s.names}><Field id="first_name" label="First name" autoComplete="given-name" value={details.first_name} onChange={event => update('first_name', event.target.value)} error={errors.first_name} disabled={busy} /><Field id="last_name" label="Last name" autoComplete="family-name" value={details.last_name} onChange={event => update('last_name', event.target.value)} error={errors.last_name} disabled={busy} /></div>
        <Field id="email" label="Work email" type="email" autoComplete="email" placeholder="you@brokerage.com" value={details.email} onChange={event => update('email', event.target.value)} error={errors.email} disabled={busy} />
        {errors.email?.includes('already exists') && <Link className={s.link} href={loginPath}>Log in instead</Link>}
        <SignupPhone country={details.country} value={details.mobile_number} disabled={busy} error={errors.mobile_number} onChange={value => update('mobile_number', value)} onCountryChange={country => {
          setDetails(previous => ({ ...previous, country, mobile_number: '' }))
          setErrors(previous => { const next = { ...previous }; delete next.mobile_number; return next })
        }} />
        <PasswordChecklist value={details.password} disabled={busy} error={errors.password} breached={breached} onChange={value => update('password', value)} />
        <SignupAgreement checked={details.agreed} disabled={busy} error={errors.agreed} onChange={value => update('agreed', value)} onNotice={setNotice} />
      </>}
      {notice && <p role="status" className={s.notice}>{notice}</p>}
      {error && <p id="signup-error" className={s.error} role="alert">{error}</p>}
      <Submit busy={busy} disabled={verify && !digits.every(Boolean)}>{verify ? busy ? 'Verifying…' : 'Verify and create account' : busy ? 'Creating account…' : 'Continue'}</Submit>
      {!verify && <p className={s.inviteNote}><Link2 size={18} aria-hidden="true" /><span>Invited by your brokerage? Open the invite link they sent you so you join their team.</span></p>}
    </form>
    {verify ? <Link href="/sign-up" className={`${s.footer} ${s.link}`} aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }}>‹ Back to your details</Link> : <p className={s.footer}>Already have an account? <Link href={loginPath} className={s.link}>Log in</Link></p>}
  </AgentAuthShell>
}
