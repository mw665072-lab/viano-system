'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Eye, X } from 'lucide-react'
import { brokerageInitials } from './broker-copy'
import s from './broker-overview.module.css'

export function BrokerDialog({ title, onClose, children, navigation = false, className = '' }: {
  title: string; onClose: () => void; children: ReactNode; navigation?: boolean; className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} aria-labelledby={titleId} className={`${s.dialog} ${navigation ? s.navigationDialog : ''} ${className}`}
    onCancel={event => { event.preventDefault(); onClose() }}>
    <div className={s.dialogHeader}>
      <h2 id={titleId}>{title}</h2>
      <button type="button" onClick={onClose} className={s.iconButton} aria-label="Close"><X size={20} aria-hidden /></button>
    </div>
    {children}
  </dialog>
}

/** A page's title row. The shell draws it for the menu pages; record pages draw their own, with the record's name. */
export function PageHeading({ title, subtitle, crumb, children }: { title: string; subtitle?: ReactNode; crumb?: ReactNode; children?: ReactNode }) {
  return <header className={s.header}>
    <div className={s.headerTitle}>{crumb && <p className={s.crumb}>{crumb}</p>}<h1>{title}</h1>{subtitle && <p className={s.subtitle}>{subtitle}</p>}</div>
    {children && <div className={s.headerActions}>{children}</div>}
  </header>
}

export function ReadOnlyBadge() {
  return <span className={`${s.chip} ${s.gray}`}><Eye size={14} aria-hidden />Read only</span>
}

export function Person({ name, detail }: { name: string; detail?: ReactNode }) {
  return <span className={s.person}><span className={s.initials} aria-hidden>{brokerageInitials(name)}</span>
    <span><strong>{name}</strong>{detail && <span className={`${s.muted} block`}>{detail}</span>}</span></span>
}

/** A client and their home; a home without a client name leads with its address. */
export function ClientHome({ name, address }: { name?: string | null; address: string }) {
  return <>{name?.trim() ? <><strong>{name}</strong><p className={s.muted}>{address}</p></> : <strong>{address}</strong>}</>
}

export function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  return <div className={s.progress} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuenow={used}
    aria-valuemax={Math.max(used, limit, 1)} aria-valuetext={`${used} of ${limit}`}>
    <span style={{ width: `${limit > 0 ? Math.min(100, used / limit * 100) : 0}%` }} />
  </div>
}

export function LimitRow({ label, used, limit }: { label: string; used: number; limit: number }) {
  return <div className={s.limit}><p><strong>{label}</strong><span>{used.toLocaleString()} of {limit.toLocaleString()}</span></p><Meter label={label} used={used} limit={limit} /></div>
}

export function StatusBadge({ status }: { status: string }) {
  const pending = ['pending', 'broker_hold', 'pending_change'].includes(status)
  const tone = pending ? s.amber : status === 'active' ? s.green : s.stored
  const label = pending ? 'Pending change' : status === 'active' ? 'Active' : status === 'stored' ? 'Stored' : 'Status unavailable'
  return <span className={`${s.chip} ${tone}`}>{label}</span>
}
