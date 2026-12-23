'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { brokerAPI, type Action, type Agent, type BrokerProperty, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { blockerLabel, brokerageError, brokerageErrorCode } from './broker-copy'
import { actionName, actionResult, BlockerList, PortfolioError } from './broker-portfolio-ui'
import { BrokerDialog, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { LinesSkeleton } from '@/components/skeletons/pages'

export function OperationDialog({ bid, action, properties, agents, onClose, onComplete }: {
  bid: string; action: Action; properties: BrokerProperty[]; agents: Agent[]
  onClose: () => void; onComplete: (result: Operation) => void
}) {
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const [confirmationError, setConfirmationError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState(false)
  const errorRef = useRef<HTMLDivElement>(null)
  const locked = useRef(false)
  const attempt = useRef<{ payload: string; key: string } | null>(null)
  const ids = properties.map(property => property.property_id)
  const ready = action === 'store' || Boolean(target)
  const request = useKeyedRequest(ready ? `${action}:${target}` : null,
    () => brokerAPI.preview(bid, action, ids, action === 'store' ? null : target))
  const current = ready ? request.data : null
  const previewError = ready ? request.error : null
  const chosen = agents.find(agent => agent.user_id === target)
  const room = chosen ? Math.max(0, chosen.property_limit - chosen.active_properties - chosen.pending_properties) : 0
  const oldRows = new Map(properties.map(property => [property.property_id, property]))
  const rows = current?.properties ?? properties.map(property => ({
    property_id: property.property_id, name: property.name, source_user_id: property.user_id, status: property.status, revision: property.revision,
  }))
  const names = new Map(agents.map(agent => [agent.user_id, agent.name]))
  const blockers = current?.blockers ?? []

  useEffect(() => {
    if (confirmationError) errorRef.current?.scrollIntoView({ block: 'nearest' })
  }, [confirmationError])

  function refreshPreview() {
    setConflict(false)
    setConfirmationError('')
    attempt.current = null
    request.retry()
  }

  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (locked.current || !current || request.isLoading || previewError || conflict || !reason.trim()) return
    locked.current = true
    setBusy(true)
    setConfirmationError('')
    const explanation = reason.trim()
    const payload = JSON.stringify([current.target_user_id, current.properties.map(row => [row.property_id, row.revision]), explanation])
    if (attempt.current?.payload !== payload) attempt.current = { payload, key: crypto.randomUUID() }
    try {
      const result = await brokerAPI.operate(bid, current, explanation, attempt.current.key)
      onComplete(result)
    } catch (error) {
      const code = brokerageErrorCode(error)
      setConflict(code === 'revision_conflict')
      setConfirmationError(code === 'revision_conflict'
        ? 'This record changed. Refresh it and review a new preview before confirming.'
        : code === 'agent_property_limit_reached' ? 'Target agent’s allocation is full' : brokerageError(error))
      if (code && code !== 'revision_conflict') request.retry()
    } finally {
      setBusy(false)
      locked.current = false
    }
  }

  const title = `${actionName[action]} ${properties.length} ${properties.length === 1 ? 'property' : 'properties'}`
  const close = () => { if (!busy) onClose() }
  return <BrokerDialog title={title} onClose={close} className={p.operationDialog}>
    <form onSubmit={confirm} className={p.previewForm}>
      <div className={p.previewBody}>
        <p className={s.muted}>Review before confirming</p>
        {action !== 'store' && <div>
          <label className={p.field}>Target agent
            <select value={target} className={s.input} disabled={busy} onChange={event => {
              setTarget(event.target.value); setConflict(false); setConfirmationError(''); attempt.current = null
            }}>
              <option value="">Choose an active agent</option>
              {agents.filter(agent => agent.active && agent.agent_seat).map(agent => <option key={agent.user_id} value={agent.user_id}>
                {agent.name} — {agent.active_properties + agent.pending_properties} of {agent.property_limit} homes used</option>)}
            </select>
          </label>
          {chosen && current && !previewError && !confirmationError && <p className={p.success}>Has room for {room} more.</p>}
        </div>}
        {ready && request.isLoading && <LinesSkeleton label="Loading preview" />}
        {Boolean(previewError) && <PortfolioError retry={refreshPreview}>{brokerageErrorCode(previewError) === 'agent_property_limit_reached'
          ? 'Target agent’s allocation is full' : brokerageError(previewError, 'Could not load the preview.')}</PortfolioError>}
        <table className={`${s.table} ${p.previewTable}`}><thead><tr><th scope="col">Property</th><th scope="col">Current agent</th><th scope="col">Status</th></tr></thead>
          <tbody>{rows.map(row => {
            const property = oldRows.get(row.property_id)
            return <tr key={row.property_id}><td data-label="Property"><strong>{property?.address || row.name}</strong>{property?.client_name && <p>{property.client_name}</p>}</td>
              <td data-label="Current agent">{names.get(row.source_user_id) ?? 'Unavailable'}</td>
              <td data-label="Status"><StatusBadge status={row.status} /></td></tr>
          })}</tbody>
        </table>
        {Boolean(blockers.length) && <section className={p.blockerBox}>
          <h3>Will wait for {blockers.reduce((count, item) => count + item.count, 0)} things to finish</h3>
          <BlockerList blockers={blockers} />
          <p>The change stays &apos;Pending&apos; until these finish. Viano rechecks every minute.</p>
        </section>}
        {current?.history_preserved && <p className={p.success}>✓ Contact history is preserved.</p>}
        <label className={p.field} htmlFor="broker-operation-reason">Reason
          <textarea id="broker-operation-reason" className={s.input} required maxLength={500} rows={3} value={reason} disabled={busy}
            aria-describedby="broker-operation-counter" onChange={event => setReason(event.target.value)} />
        </label>
        <p className={s.muted} id="broker-operation-counter">{reason.length} / 500 · shown in History</p>
        {confirmationError && <div ref={errorRef}><PortfolioError>{confirmationError}{conflict && <button type="button" className={s.button} onClick={refreshPreview}>Refresh preview</button>}</PortfolioError></div>}
      </div>
      <footer className={p.previewFooter}>
        <button type="button" className={s.button} onClick={close} disabled={busy}>Cancel</button>
        <button className={`${s.button} ${s.primary}`} disabled={!current || !!previewError || request.isLoading || busy || conflict || !reason.trim()}>
          {busy ? 'Confirming…' : `Confirm ${action}`}
        </button>
      </footer>
    </form>
  </BrokerDialog>
}

export function OperationToast({ result, onDismiss }: { result: Operation | null; onDismiss: () => void }) {
  if (!result) return null
  const action = actionResult[result.action as Action] ?? 'updated'
  const count = result.property_ids.length
  const pending = result.state === 'pending'
  const message = result.state === 'completed' ? `Done. ${count} ${count === 1 ? 'property' : 'properties'} ${action}.`
    : pending ? result.blockers.length ? `Started. Waiting on ${blockerLabel(result.blockers[0].code)}.` : 'Started. Review progress in Operations.'
      : 'The change could not be completed.'
  return <div className={p.toast} role="status"><p>{message}</p>{pending && <Link href="/broker/operations">Operations</Link>}
    <button className={s.iconButton} aria-label="Dismiss notification" onClick={onDismiss}>×</button></div>
}
