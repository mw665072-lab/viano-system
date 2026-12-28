'use client'

import { useState, type ReactNode } from 'react'
import { brokerAPI, type Agent, type Removal } from '@/lib/brokerages'
import { brokerageError } from './broker-copy'
import { BrokerDialog, ClientHome, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'

/** Reviews what is left with the agent, then removes them. The server refuses while live homes remain. */
export function RemoveAgentButton({ bid, agent, disabled, primary = false, onRemoved, children }: {
  bid: string; agent: Pick<Agent, 'user_id' | 'name'>; disabled?: boolean; primary?: boolean; onRemoved: () => void; children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [removal, setRemoval] = useState<Removal | null>(null)

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() }
    catch (failure) { setError(brokerageError(failure, fallback)) }
    finally { setBusy(false) }
  }
  const review = () => run(async () => setRemoval(await brokerAPI.removalPreview(bid, agent.user_id)), 'Could not review removal. Try again.')
  const remove = () => run(async () => {
    if (!removal?.can_remove) return
    await brokerAPI.remove(bid, removal)
    setRemoval(null)
    onRemoved()
  }, 'Could not remove this agent. Try again.')

  return <>
    <button type="button" className={`${s.button} ${primary ? s.primary : ''}`} disabled={disabled || busy} onClick={() => void review()}>{children}</button>
    {!removal && error && <p className={s.inlineError} role="alert">{error}</p>}
    {removal && <BrokerDialog title={`Remove ${agent.name}?`} onClose={() => { if (!busy) setRemoval(null) }}>
      <p>{removal.can_remove ? `${agent.name} loses access to the brokerage right away.${removal.total_properties ? ' Their stored properties move to your read-only custody.' : ''}`
        : removal.total_properties ? `${agent.name} still has active properties or a pending change. Reassign or store them first.` : 'Wait for pending property changes to finish before removing this agent.'}</p>
      {!!removal.properties.length && <ul className={s.dialogList}>{removal.properties.map(property => <li key={property.property_id}><span><ClientHome name={property.client_name} address={property.address || property.name} /></span><StatusBadge status={property.status} /></li>)}</ul>}
      {error && <p className={s.inlineError} role="alert">{error}</p>}
      <div className={s.dialogActions}>
        <button className={s.button} disabled={busy} onClick={() => setRemoval(null)}>{removal.can_remove ? 'Cancel' : 'Close'}</button>
        {removal.can_remove && <button className={`${s.button} ${s.danger}`} disabled={busy} onClick={() => void remove()}>{busy ? 'Removing…' : 'Remove agent'}</button>}
      </div>
    </BrokerDialog>}
  </>
}
