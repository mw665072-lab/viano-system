'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, authAPI, getAuthToken } from '@/lib/api'
import { brokerAPI } from '@/lib/brokerages'
import AgentAuthShell from '@/components/auth/agent-auth-shell'
import { Field, Submit, focusField } from '@/components/auth/agent-auth-fields'
import { CodeBoxes, focusFirstCode, ResendCode, useResendClock } from '@/components/auth/signup-fields'
import { COMPANY_NAME_LIMIT, EMPTY_CODE } from '@/components/auth/broker-signup-state'
import s from '@/components/auth/agent-auth.module.css'

const CODE_ID = 'register-text-code'
const SIGN_IN = '/login?next=%2Fbroker%2Fregister'

export default function RegisterCompany() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [verified, setVerified] = useState(false)
  const [ready, setReady] = useState(false)
  const [member, setMember] = useState(false)
  const [phone, setPhone] = useState('')
  const [digits, setDigits] = useState(EMPTY_CODE)
  const [resendAt, setResendAt] = useState(0)
  const [remaining, resetClock] = useResendClock(resendAt)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState('')

  useEffect(() => {
    if (!getAuthToken()) {
      router.replace(SIGN_IN)
      return
    }
    let live = true
    Promise.all([authAPI.getUser(), brokerAPI.me()]).then(([user, context]) => {
      if (!live) return
      setMember(Boolean(context.membership))
      setEmail(user.email)
      setPhone(user.mobile_number ?? '')
      setVerified(Boolean(user.phone_verified))
      setReady(true)
    }).catch(err => {
      if (!live) return
      if (err instanceof ApiError && err.status === 401) router.replace(SIGN_IN)
      else setError('Could not load your account. Refresh the page to try again.')
    })
    return () => { live = false }
  }, [router])

  async function run(request: () => Promise<unknown>, fallback: string, creating = false) {
    setBusy(true)
    setError('')
    try {
      await request()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) router.replace(SIGN_IN)
      else if (creating && err instanceof ApiError && err.status === 409) {
        const context = await brokerAPI.me().catch(() => null)
        if (context?.membership) setMember(true)
        else setError(fallback)
      } else setError(fallback)
    } finally {
      setBusy(false)
    }
  }

  function sendText() {
    void run(async () => {
      const result = await authAPI.sendPhoneOTP()
      if (!result.success) throw new Error()
      setDigits(EMPTY_CODE)
      setResendAt(Date.now() + 45_000)
      resetClock()
      focusFirstCode(CODE_ID)
    }, 'Could not send a text code. Try again.')
  }

  function createCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const companyName = name.trim()
    if (!companyName) {
      setNameError('Enter your company name.')
      focusField('company-name')
      return
    }
    void run(async () => {
      await brokerAPI.register(companyName)
      router.replace('/broker/plans')
    }, 'Could not create the company. Try again.', true)
  }

  return <AgentAuthShell brokerage={{
    headline: 'Turn your account into a brokerage.',
    description: "Keep your login. Your own properties stay private and you won't take an agent seat.",
  }}>
    <header>
      <h1>Register a company</h1>
      {ready && <p className={s.subtitle}>{email ? <>Signed in as {email}. </> : null}You&apos;ll become the company&apos;s broker.</p>}
    </header>
    {error && <p id="register-error" className={s.error} role="alert">{error}</p>}
    {member ? <p className={s.error} role="alert">This account already belongs to a brokerage. <Link className={s.link} href="/broker/login">Brokerage login</Link></p> : !ready ? (
      !error && <p className={s.subtitle} role="status">Checking your account…</p>
    ) : !verified && !phone ? <p className={s.subtitle}>
      Add and verify a mobile number in <Link href="/profile" className={s.link}>your profile</Link> before creating a brokerage.
    </p> : !verified ? <form className={s.form} onSubmit={event => {
      event.preventDefault()
      if (!resendAt || !digits.every(Boolean)) return
      void run(async () => {
        const result = await authAPI.verifyPhoneOTP({ code: digits.join('') })
        if (!result.phone_verified) {
          focusFirstCode(CODE_ID)
          throw new Error()
        }
        setVerified(true)
        focusField('company-name')
      }, 'That text code is wrong or expired.')
    }}>
      <p className={s.subtitle}>Verify your mobile number before creating a brokerage.</p>
      {!resendAt ? <button type="button" className={s.submit} disabled={busy} onClick={sendText}>{busy ? 'Sending code…' : 'Send text code'}</button> : <>
        <CodeBoxes id={CODE_ID} label="Text message code" digits={digits} onChange={setDigits} disabled={busy}
          errorId={error === 'That text code is wrong or expired.' ? 'register-error' : undefined} />
        <ResendCode remaining={remaining} disabled={busy} onResend={sendText} />
        <Submit busy={busy} disabled={!digits.every(Boolean)}>{busy ? 'Verifying…' : 'Verify mobile number'}</Submit>
      </>}
    </form> : <form className={s.form} onSubmit={createCompany} noValidate>
      <Field id="company-name" label="Company name" autoComplete="organization" placeholder="Palm Paradise Group" required maxLength={COMPANY_NAME_LIMIT} value={name} disabled={busy} error={nameError} hint={name.length >= 180 ? `${name.length} / ${COMPANY_NAME_LIMIT} characters` : undefined} onChange={event => { setName(event.target.value); setNameError('') }} />
      <Submit busy={busy}>{busy ? 'Creating company…' : 'Create company'}</Submit>
    </form>}
  </AgentAuthShell>
}
