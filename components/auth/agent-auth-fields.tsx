'use client'

import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import s from './agent-auth.module.css'

export function Field({ id, label, error, hint, labelAction, ...props }: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; error?: string; hint?: string; labelAction?: React.ReactNode }) {
  const [visible, setVisible] = useState(false)
  const password = props.type === 'password'
  return <div className={s.field}><div className={s.labelRow}><label htmlFor={id}>{label}</label>{labelAction}</div><div className={password ? s.password : undefined}>
    <input {...props} id={id} name={id} className={`${s.input} ${props.inputMode === 'numeric' ? s.code : ''}`} type={password && visible ? 'text' : props.type} aria-invalid={!!error} aria-describedby={[error ? `${id}-error` : '', hint ? `${id}-hint` : '', props['aria-describedby']].filter(Boolean).join(' ') || undefined} />
    {password && <button type="button" className={s.eye} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible(!visible)} disabled={props.disabled}>{visible ? <EyeOff size={20} /> : <Eye size={20} />}</button>}
  </div>{hint && <p id={`${id}-hint`} className={s.hint}>{hint}</p>}{error && <p id={`${id}-error`} className={s.fieldError}>{error}</p>}</div>
}

export function Submit({ busy, disabled, children }: { busy: boolean; disabled?: boolean; children: React.ReactNode }) {
  return <button type="submit" className={s.submit} disabled={busy || disabled} aria-busy={busy}>{busy && <Loader2 size={18} className={s.spinner} aria-hidden="true" />}{children}</button>
}

export function focusField(id: string) { requestAnimationFrame(() => document.getElementById(id)?.focus()) }
