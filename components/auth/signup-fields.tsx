'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { AsYouType, type CountryCode } from 'libphonenumber-js/min'
import { Field, focusField } from './agent-auth-fields'
import CountryPicker from './country-picker'
import { passwordRules } from './signup-validation'
import s from './agent-auth.module.css'

export function SignupProgress({ labels, step, numbered = false }: { labels: string[]; step: number; numbered?: boolean }) {
  return <ol className={s.progress} aria-label="Account setup progress">
    {labels.map((label, index) => <li key={label} aria-current={index + 1 === step ? 'step' : undefined} data-complete={index + 1 < step}>
      <span aria-hidden="true" />{!numbered && index + 1 < step ? '✓' : index + 1} · {label}
    </li>)}
  </ol>
}

export function SignupPhone({ country, value, disabled, error, onChange, onCountryChange }: {
  country: CountryCode; value: string; disabled: boolean; error?: string
  onChange: (value: string) => void; onCountryChange: (country: CountryCode) => void
}) {
  return <div className={s.field}>
    <label htmlFor="mobile_number">Mobile number</label>
    <div className={s.phoneControl} data-invalid={!!error}>
      <CountryPicker value={country} disabled={disabled} onChange={onCountryChange} />
      <input id="mobile_number" type="tel" inputMode="tel" autoComplete="tel-national"
        placeholder={country === 'US' ? '(727) 555-0123' : 'Phone number'} value={value} disabled={disabled} aria-invalid={!!error}
        aria-describedby={error ? 'phone-hint phone-error' : 'phone-hint'} onChange={event => {
          const raw = event.target.value
          onChange(raw.length < value.length ? raw : new AsYouType(country).input(raw))
        }} />
    </div>
    <p id="phone-hint" className={s.hint}>We&apos;ll text a 6-digit code to confirm it. Text alerts stay off until you turn them on.</p>
    {error && <p id="phone-error" className={s.fieldError}>{error}</p>}
  </div>
}

export function PasswordChecklist({ value, disabled, error, breached, onChange }: {
  value: string; disabled: boolean; error?: string; breached?: boolean; onChange: (value: string) => void
}) {
  return <>
    <Field id="password" label="Password" type="password" autoComplete="new-password" value={value}
      onChange={event => onChange(event.target.value)} error={error} aria-describedby="password-rules" disabled={disabled} />
    <ul id="password-rules" className={s.passwordRules}>{passwordRules.map(rule => {
      const met = rule.test(value)
      return <li key={rule.label} data-met={met}><span aria-hidden="true">{met ? '✓' : '○'}</span>
        <span className={s.srOnly}>{met ? 'Met: ' : 'Not met: '}</span>{rule.label}</li>
    })}<li data-failed={!!breached}><span aria-hidden="true">{breached ? '✕' : '○'}</span>Not a common password
      <span className={s.srOnly}>{breached ? ': rejected' : ': checked on submission'}</span></li></ul>
  </>
}

export function SignupAgreement({ checked, disabled, error, onChange, onNotice }: {
  checked: boolean; disabled: boolean; error?: string; onChange: (value: boolean) => void; onNotice: (notice: string) => void
}) {
  function legal(label: string, url: string | undefined) {
    return url && /^https?:\/\//.test(url)
      ? <a className={s.link} href={url} target="_blank" rel="noreferrer">{label}</a>
      : <button type="button" className={s.link} onClick={() => onNotice(`${label} is not published here yet. Contact your Viano support representative for a copy.`)}>{label}</button>
  }
  return <div>
    <div className={s.agreement}>
      <input id="agreed" type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} disabled={disabled}
        aria-label="I agree to the Terms and Privacy Policy." aria-invalid={!!error} aria-describedby={error ? 'agreed-error' : undefined} />
      <div><label htmlFor="agreed">I agree to the </label>{legal('Terms', process.env.NEXT_PUBLIC_TERMS_URL)} and {legal('Privacy Policy', process.env.NEXT_PUBLIC_PRIVACY_URL)}.</div>
    </div>
    {error && <p id="agreed-error" className={s.fieldError}>{error}</p>}
  </div>
}

export function CodeBoxes({ id, label, digits, disabled, errorId, action, verified, onChange }: {
  id: string; label: string; digits: string[]; disabled: boolean; errorId?: string
  action?: ReactNode; verified?: boolean; onChange: (digits: string[]) => void
}) {
  function focus(index: number) {
    document.getElementById(`${id}-${index + 1}`)?.focus()
  }
  function enter(index: number, input: string) {
    const value = input.replace(/\D/g, '')
    const next = [...digits]
    const start = value.length === 6 ? 0 : index
    if (!value) next[index] = ''
    else value.slice(0, 6 - start).split('').forEach((digit, offset) => { next[start + offset] = digit })
    focus(Math.min(start + value.length, 5))
    onChange(next)
  }
  return <fieldset className={s.otpField} data-verified={verified} aria-describedby={errorId}>
    <legend><span className={s.codeLegend}><span>{label}{verified && <span className={s.verified}>Verified</span>}</span>{action}</span></legend>
    <div className={s.otpBoxes}>{digits.map((digit, index) => <input key={index} id={`${id}-${index + 1}`}
      className={s.otpDigit} aria-label={`${label} digit ${index + 1}`} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'}
      type="text" value={digit} disabled={disabled} aria-invalid={!!errorId} aria-describedby={errorId}
      onChange={event => enter(index, event.target.value)} onFocus={event => event.target.select()}
      onPaste={event => { event.preventDefault(); enter(index, event.clipboardData.getData('text')) }}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          focus(Math.max(0, Math.min(5, index + (event.key === 'ArrowLeft' ? -1 : 1))))
        }
        if (event.key === 'Backspace' && !digit && index > 0) {
          event.preventDefault()
          focus(index - 1)
        }
      }} />)}</div>
  </fieldset>
}

export function useResendClock(resendAt: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  return [Math.max(0, Math.ceil((resendAt - now) / 1000)), () => setNow(Date.now())] as const
}

export function ResendCode({ remaining, disabled, onResend }: { remaining: number; disabled: boolean; onResend: () => void }) {
  return <div className={s.resendRow}>
    <span>Didn&apos;t get it?</span>
    <button type="button" className={s.link} disabled={disabled || remaining > 0}
      onClick={onResend}>
      {remaining > 0 ? `Resend code in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}` : 'Resend code'}
    </button>
  </div>
}

export function focusFirstCode(id: string) {
  focusField(`${id}-1`)
}
