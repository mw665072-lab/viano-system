'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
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

export function StatusBadge({ status }: { status: string }) {
  const pending = ['pending', 'broker_hold', 'pending_change'].includes(status)
  const tone = pending ? s.amber : status === 'active' ? s.green : s.stored
  const label = pending ? 'Pending change' : status === 'active' ? 'Active' : status === 'stored' ? 'Stored' : 'Status unavailable'
  return <span className={`${s.chip} ${tone}`}>{label}</span>
}
