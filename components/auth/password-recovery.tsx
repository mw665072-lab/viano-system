'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ApiError, authAPI, clearAuth } from '@/lib/api'
import AgentAuthShell from './agent-auth-shell'
import { Field, Submit, focusField } from './agent-auth-fields'
import { EMPTY_CODE } from './broker-signup-state'
import { CodeBoxes, focusFirstCode, ResendCode } from './signup-fields'
import s from './agent-auth.module.css'

const CODE_ID = 'recovery-code'

export default function PasswordRecovery() {
  const router = useRouter()
  const params = useSearchParams()
  const brokerage = params.get('account') === 'broker'
  const login = brokerage ? '/broker/login' : '/login'
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'success'>('email')
  const [email, setEmail] = useState('')
  const [digits, setDigits] = useState(EMPTY_CODE)
  const [codeRejected, setCodeRejected] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [recoveryId, setRecoveryId] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [expiresAt, setExpiresAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [resends, setResends] = useState(0)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  useEffect(() => {
    if (step === 'code') focusFirstCode(CODE_ID)
    else focusField(step === 'email' ? 'email' : 'new-password')
  }, [step])
  useEffect(() => { if (codeRejected && !busy) focusFirstCode(CODE_ID) }, [codeRejected, busy])
  useEffect(() => {
    if (step !== 'success') return
    const timer = setTimeout(() => router.replace(login), 4000)
    return () => clearTimeout(timer)
  }, [step, router, login])
  const cooldown = Math.max(0, Math.ceil((resendAt - now) / 1000))
  const expired = step === 'password' && expiresAt <= now
  const strength = password.length < 8 ? 'Too short' : password.length < 12 ? 'Fair' : password.length < 16 ? 'Good' : 'Strong'

  function startAgain() {
    if (inFlight.current) return
    setStep('email'); setDigits(EMPTY_CODE); setPassword(''); setConfirm(''); setResetToken(''); setRecoveryId(''); setError(''); setNotice(''); setResends(0)
  }
  async function run(action: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true; setBusy(true); setError(''); setCodeRejected(false); setNotice('')
    try { await action() }
    catch (error) {
      setError(error instanceof ApiError ? error.message : 'Unable to connect. Check your connection and try again.')
    } finally { inFlight.current = false; setBusy(false) }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (step === 'password' && password !== confirm) { setError('Passwords must match.'); focusField('confirm-password'); return }
    await run(async () => {
      if (step === 'email') {
        const result = await authAPI.forgotPassword(email.trim())
        setRecoveryId(result.recovery_id); setNotice(result.message); setNow(Date.now()); setResendAt(Date.now() + 60000); setStep('code')
      } else if (step === 'code') {
        if (!digits.every(Boolean)) return
        try {
          const result = await authAPI.verifyResetCode(recoveryId, digits.join(''))
          setResetToken(result.reset_token); setExpiresAt(Date.now() + result.expires_in * 1000); setDigits(EMPTY_CODE); setStep('password')
        } catch (error) {
          if (error instanceof ApiError && error.status === 400) { setDigits(EMPTY_CODE); setCodeRejected(true) }
          throw error
        }
      } else if (step === 'password' && !expired) {
        try {
          await authAPI.resetPassword(resetToken, password, confirm)
          clearAuth(); setResetToken(''); setRecoveryId(''); setStep('success')
        } finally { setPassword(''); setConfirm('') }
      }
    })
  }
  return <AgentAuthShell brokerage={brokerage}>
    <header><h1>{step === 'success' ? 'Password reset' : step === 'password' ? 'Choose a new password' : step === 'code' ? 'Check your email' : 'Forgot password?'}</h1>
      <p className={s.subtitle}>{step === 'email' ? 'Enter your account email to request a verification code.' : step === 'code' ? 'Enter the 6-digit code. Codes expire after 10 minutes.' : step === 'password' ? 'Use a strong, unique password. Clerk checks your account’s password policy.' : 'Your password has been changed. Please log in again.'}</p></header>
    {error && <p id="recovery-error" className={s.error} role="alert">{error}</p>}
    {notice && <p className={s.notice} role="status">{notice}</p>}
    {step === 'success' ? <p className={s.notice} role="status">Redirecting to login… <Link href={login} className={s.link}>Log in now</Link></p> : <form method="post" onSubmit={submit} className={s.form}>
      {step === 'email' && <Field id="email" label="Email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />}
      {step === 'code' && <>
        <CodeBoxes id={CODE_ID} label="Verification code" digits={digits} disabled={busy} errorId={codeRejected ? 'recovery-error' : undefined} onChange={next => {
          setDigits(next)
          if (codeRejected) { setCodeRejected(false); setError('') }
        }} />
        {resends >= 3 && cooldown === 0 ? <p className={s.hint}>Resend limit reached</p> : <ResendCode remaining={cooldown} disabled={busy} onResend={() => void run(async () => {
          const result = await authAPI.resendResetCode(recoveryId)
          setNotice(result.message); setDigits(EMPTY_CODE); setResends(n => n + 1); setNow(Date.now()); setResendAt(Date.now() + 60000); focusFirstCode(CODE_ID)
        })} />}
      </>}
      {step === 'password' && <>
        <Field id="new-password" label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={1024} value={password} onChange={e => setPassword(e.target.value)} disabled={busy || expired} hint="Prefer a long passphrase. Avoid reused or compromised passwords." />
        <p className={s.hint} aria-live="polite">Password strength: {strength}</p>
        <Field id="confirm-password" label="Confirm password" type="password" autoComplete="new-password" required minLength={8} maxLength={1024} value={confirm} onChange={e => setConfirm(e.target.value)} disabled={busy || expired} />
        <p role="status" className={s.hint}>{expired ? 'Your reset token expired. Start again.' : `Reset authorization expires in ${Math.ceil((expiresAt - now) / 1000)}s.`}</p>
      </>}
      {!expired && <Submit busy={busy} disabled={step === 'code' && !digits.every(Boolean)}>{busy ? 'Please wait…' : step === 'email' ? 'Send verification code' : step === 'code' ? 'Verify code' : 'Reset password'}</Submit>}
      {step !== 'email' && <button className={s.link} disabled={busy} type="button" onClick={startAgain}>{step === 'code' ? 'Change email' : 'Start again'}</button>}
    </form>}
    <p className={s.footer}><Link className={s.link} href={login}>Back to login</Link></p>
  </AgentAuthShell>
}
