'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { parsePhoneNumberFromString, type PhoneNumber } from 'libphonenumber-js/min'
import { ApiError, authAPI, isAuthenticated, saveAuth } from '@/lib/api'
import { Field, Submit, focusField } from './agent-auth-fields'
import AgentAuthShell from './agent-auth-shell'
import { BROKER_STEPS, COMPANY_NAME_LIMIT, EMPTY_CODE, PLAN_ONBOARDING_PATH, useBrokerSignupState } from './broker-signup-state'
import { CodeBoxes, focusFirstCode, PasswordChecklist, ResendCode, SignupAgreement, SignupPhone, SignupProgress, useResendClock } from './signup-fields'
import { passwordRules, signupFailure } from './signup-validation'
import s from './agent-auth.module.css'

type Problem = { message: string; wrongCode?: boolean; member?: boolean; retry?: boolean }

const DETAILS_PATH = '/broker/signup'
const VERIFY_PATH = '/broker/signup/verify'
const VERIFY_ERROR = 'broker-verification-error'
const CODE_ID = 'broker-text-code'
const PITCH = {
  headline: 'Run your whole team in Viano.',
  description: 'Invite your agents, see every home they care for, and keep client relationships with the company.',
}

function maskedPhone(phone: PhoneNumber | undefined, number: string) {
  const lastTwo = number.slice(-2)
  if (phone?.country === 'US') return `+1 (${phone.nationalNumber.slice(0, 3)}) •••-••${lastTwo}`
  return `+${phone?.countryCallingCode ?? ''} ••• ••${lastTwo}`
}

function explainVerification(error: unknown): Problem {
  const common = signupFailure(error)
  if (common.code === 'rate_limited') return { message: common.message }
  if (common.code === 'form_code_incorrect' || common.code === 'verification_expired') {
    return { wrongCode: true, message: 'That text code is wrong or expired. Nothing has been created yet.' }
  }
  if (error instanceof ApiError) {
    const details = error.detail && typeof error.detail === 'object' ? error.detail as { code?: string } : {}
    if (details.code === 'already_a_member') return { member: true, message: 'This account already belongs to a brokerage.' }
    if (error.status < 500) return { message: 'Could not verify the code. Check your latest text or request a new code.' }
  }
  return { retry: true, message: 'Could not create the company. Try again.' }
}

export default function BrokerSignup({ verify = false }: { verify?: boolean }) {
  const router = useRouter()
  const { details, setDetails, challenge, setChallenge, errors, setErrors } = useBrokerSignupState()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [notice, setNotice] = useState('')
  const [verified, setVerified] = useState(false)
  const [remaining, resetClock] = useResendClock(challenge.resendAt)
  const locked = useRef(false)
  const completed = useRef(false)
  const initialError = useRef(Object.keys(errors)[0])
  const phone = parsePhoneNumberFromString(details.mobile_number, details.country)
  const email = details.email.trim()
  const canVerify = Boolean(challenge.destination && challenge.destination === phone?.number)

  useEffect(() => {
    if (completed.current) return
    if (isAuthenticated()) router.replace('/broker/register')
    else if (verify && !canVerify) router.replace(DETAILS_PATH)
    else if (verify) focusFirstCode(CODE_ID)
    else if (initialError.current) focusField(initialError.current)
  }, [verify, canVerify, router])

  function update(field: keyof typeof details, value: string | boolean) {
    setDetails(previous => ({ ...previous, [field]: value }))
    setErrors(previous => { const next = { ...previous }; delete next[field]; return next })
    setProblem(null)
  }

  async function send(destination: string) {
    const result = await authAPI.sendPreRegisterOTP({ phone: destination })
    if (!result.success) throw new Error()
    setChallenge({ destination, resendAt: Date.now() + 45_000, digits: EMPTY_CODE })
    resetClock()
  }

  async function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current) return
    const invalid: Record<string, string> = {}
    if (!details.company_name.trim() || details.company_name.trim().length > COMPANY_NAME_LIMIT) invalid.company_name = 'Enter a company name of 1 to 200 characters.'
    if (!details.first_name.trim()) invalid.first_name = 'Enter your first name.'
    if (!details.last_name.trim()) invalid.last_name = 'Enter your last name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid.email = 'Enter a valid work email.'
    if (!phone?.isValid() || phone.country !== details.country) invalid.mobile_number = 'Enter a valid number for the selected country.'
    if (!passwordRules.every(rule => rule.test(details.password))) invalid.password = 'Meet all the password requirements below.'
    if (!details.agreed) invalid.agreed = 'Agree to the Terms and Privacy Policy to continue.'
    setErrors(invalid)
    setProblem(null)
    setNotice('')
    if (Object.keys(invalid).length) {
      focusField(Object.keys(invalid)[0])
      return
    }
    locked.current = true
    setBusy(true)
    try {
      if (phone && (!canVerify || remaining === 0)) await send(phone.number)
      router.push(VERIFY_PATH)
    } catch (err) {
      const failure = signupFailure(err)
      setProblem({ message: failure.code === 'rate_limited' ? failure.message : 'Could not send the text code. Try again.' })
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function resend() {
    if (locked.current || remaining > 0 || verified) return
    locked.current = true
    setBusy(true)
    setProblem(null)
    setNotice('')
    try {
      await send(challenge.destination)
      setNotice('A new text code has been sent.')
      focusFirstCode(CODE_ID)
    } catch (err) {
      const failure = signupFailure(err)
      setProblem({ message: failure.code === 'rate_limited' ? failure.message : 'Could not send the text code. Try again.' })
      if (failure.code === 'rate_limited') {
        setChallenge(previous => ({ ...previous, resendAt: Date.now() + 60_000 }))
        resetClock()
      }
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function verifyAndCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current || completed.current || !canVerify || !challenge.digits.every(Boolean)) return
    locked.current = true
    setBusy(true)
    setProblem(null)
    setNotice('')
    try {
      const identity = { email, first_name: details.first_name.trim(), last_name: details.last_name.trim() }
      const result = await authAPI.brokerageSignup({
        ...identity,
        company_name: details.company_name.trim(),
        mobile_number: challenge.destination,
        password: details.password,
        phone_otp: challenge.digits.join(''),
      })
      if (!result.success) throw new Error()
      completed.current = true
      setVerified(true)
      const loginPath = `/broker/login?next=${encodeURIComponent(PLAN_ONBOARDING_PATH)}&created=1`
      try {
        if (result.access_token) {
          saveAuth({ ...identity, success: true, user_id: result.user_id, access_token: result.access_token })
        } else {
          const session = await authAPI.brokerageLogin({ email: identity.email, password: details.password })
          if (!session.success) throw new Error()
          saveAuth(session, false)
        }
        router.replace(PLAN_ONBOARDING_PATH)
      } catch {
        router.replace(loginPath)
      }
    } catch (err) {
      const common = signupFailure(err)
      if (common.field) {
        setErrors({ [common.field]: common.message })
        router.replace(DETAILS_PATH)
        return
      }
      const failure = explainVerification(err)
      setProblem(failure)
      if (failure.wrongCode) {
        setChallenge(previous => ({ ...previous, digits: EMPTY_CODE, resendAt: 0 }))
        focusFirstCode(CODE_ID)
      } else if (common.code === 'rate_limited') {
        setChallenge(previous => ({ ...previous, digits: EMPTY_CODE, resendAt: Date.now() + 60_000 }))
        resetClock()
        focusFirstCode(CODE_ID)
      }
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  if (verify && !canVerify) return <AgentAuthShell brokerage={PITCH}><p role="status">Returning to your details…</p></AgentAuthShell>

  return <AgentAuthShell brokerage={PITCH}>
    <SignupProgress labels={BROKER_STEPS} step={verify ? 2 : 1} numbered />
    <header>
      <h1>{verify ? 'Enter your code' : 'Register your company'}</h1>
      <p className={s.subtitle}>{verify ? <>We sent a 6-digit code to <strong>{maskedPhone(phone, challenge.destination)}</strong>.</> : "You'll be the company's broker."}</p>
    </header>
    <form className={s.form} noValidate onSubmit={verify ? verifyAndCreate : submitDetails}>
      {verify ? <div className={s.codeGroup}>
        <CodeBoxes id={CODE_ID} label="Text message code" digits={challenge.digits} disabled={busy || verified}
          verified={verified} errorId={problem?.wrongCode ? VERIFY_ERROR : undefined}
          action={!verified && <Link className={s.link} href={DETAILS_PATH} aria-label="Change mobile number"
            aria-disabled={busy} onClick={event => { if (busy) event.preventDefault() }}>Change</Link>}
          onChange={digits => {
            setChallenge(previous => ({ ...previous, digits }))
            if (problem?.wrongCode) setProblem(null)
          }} />
        {!verified && <ResendCode remaining={remaining} disabled={busy} onResend={() => void resend()} />}
      </div> : <>
        <Field id="company_name" label="Company name" autoComplete="organization" placeholder="Palm Paradise Group" required maxLength={COMPANY_NAME_LIMIT}
          value={details.company_name} onChange={event => update('company_name', event.target.value)} error={errors.company_name} disabled={busy}
          hint={details.company_name.length >= 180 ? `${details.company_name.length} / ${COMPANY_NAME_LIMIT} characters` : undefined} />
        <div className={s.names}>
          <Field id="first_name" label="First name" autoComplete="given-name" value={details.first_name} onChange={event => update('first_name', event.target.value)} error={errors.first_name} disabled={busy} />
          <Field id="last_name" label="Last name" autoComplete="family-name" value={details.last_name} onChange={event => update('last_name', event.target.value)} error={errors.last_name} disabled={busy} />
        </div>
        <Field id="email" label="Work email" type="email" autoComplete="email" placeholder="you@company.com" value={details.email} onChange={event => update('email', event.target.value)} error={errors.email} disabled={busy} />
        <SignupPhone country={details.country} value={details.mobile_number} disabled={busy} error={errors.mobile_number}
          onChange={value => update('mobile_number', value)} onCountryChange={country => {
            setDetails(previous => ({ ...previous, country, mobile_number: '' }))
            setErrors(previous => { const next = { ...previous }; delete next.mobile_number; return next })
          }} />
        <PasswordChecklist value={details.password} disabled={busy} error={errors.password} breached={errors.password?.includes('data breach')} onChange={value => update('password', value)} />
        <SignupAgreement checked={details.agreed} disabled={busy} error={errors.agreed} onChange={value => update('agreed', value)} onNotice={setNotice} />
      </>}
      {notice && <p role="status" className={s.notice}>{notice}</p>}
      {problem && <div id={VERIFY_ERROR} role="alert" className={s.error}>
        {problem.message}{' '}
        {problem.wrongCode && <button type="button" className={s.link} disabled={busy} onClick={() => void resend()}>Send a new code</button>}
        {problem.member && <Link className={s.link} href="/broker/login">Brokerage login</Link>}
      </div>}
      <Submit busy={busy} disabled={verify && (verified || problem?.member || !challenge.digits.every(Boolean))}>
        {verify ? verified ? 'Opening plans…' : busy ? 'Verifying…' : problem?.retry ? 'Retry' : 'Verify and create company' : busy ? 'Sending code…' : 'Send verification code'}
      </Submit>
      {verify && <p className={s.hint}>Your company starts with no seats until you choose a plan.</p>}
    </form>
    {!verify && <div className={s.footer}>
      <p>Already have a Viano account? <Link className={s.link} href="/broker/register">Register a company with it</Link></p>
      <Link className={s.link} href="/broker/login">Brokerage login</Link>
    </div>}
  </AgentAuthShell>
}
