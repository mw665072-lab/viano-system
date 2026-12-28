'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { brokerAPI, type Action, type Agent, type BrokerProperty, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { blockerLabel, brokerageError, brokerageErrorCode } from './broker-copy'
import { actionName, actionResult, BlockerList, PortfolioError } from './broker-portfolio-ui'
import { BrokerDialog, ClientHome, Person } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { LinesSkeleton } from '@/components/skeletons/pages'

export function OperationDialog({ bid, action, properties, agents, onClose, onComplete }: {
  bid: string; action: Action; properties: BrokerProperty[]; agents: Agent[]
  onClose: () => void; onComplete: (result: Operation) => void
}) {
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const [filter, setFilter] = useState('')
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
  const roomFor = (agent: Agent) => Math.max(0, agent.property_limit - agent.active_properties - agent.pending_properties)
  // A single current owner of live homes has nothing to receive.
  const owners = new Set(properties.map(property => property.user_id))
  const candidates = agents.filter(agent => agent.active && agent.agent_seat && !(action === 'reassign' && owners.size === 1 && owners.has(agent.user_id)
    && properties.every(property => property.status === 'active')))
  const visible = candidates.filter(agent => agent.user_id === target || `${agent.name} ${agent.email ?? ''}`.toLowerCase().includes(filter.trim().toLowerCase()))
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

  const amount = `${properties.length} ${properties.length === 1 ? 'property' : 'properties'}`
  const title = `${actionName[action]} ${amount}`
  // A move retires every reminder already past its date, including earlier this month.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const late = properties.filter(property => property.next_touchpoint && property.next_touchpoint.on < today).length
  const consequences = action === 'store' ? ['Outreach stops and nothing new is scheduled.', 'Documents, systems and contact history are kept.', 'Stored properties do not count toward your property limit.']
    : ['Documents, systems and contact history move with each client.', `Future touchpoints go to ${chosen?.name ?? 'the new agent'}.`,
      ...(late ? [`Reminders already past their date are retired for ${late} ${late === 1 ? 'property' : 'properties'} and will not be sent later.`] : [])]
  const close = () => { if (!busy) onClose() }
  return <BrokerDialog title={title} onClose={close} className={p.operationDialog}>
    <form onSubmit={confirm} className={p.previewForm}>
      <div className={p.previewBody}>
        <ul className={p.moving} aria-label="Selected properties">{properties.map(property => <li key={property.property_id}>
          <div><ClientHome name={property.client_name} address={property.address || property.name} /></div><span>{names.get(property.user_id) ?? ''}</span></li>)}</ul>
        {action !== 'store' && <fieldset className={p.agentOptions} disabled={busy}><legend>New agent</legend>
          {candidates.length > 6 && <label className={p.search}><Search size={18} aria-hidden /><input type="search" aria-label="Search agents" placeholder="Search agents"
            value={filter} onChange={event => setFilter(event.target.value)} /></label>}
          <div className={p.agentList}>{visible.map(agent => {
            const room = roomFor(agent)
            return <label key={agent.user_id} className={p.agentOption}>
              <Person name={agent.name} detail={`${agent.active_properties + agent.pending_properties} of ${agent.property_limit} properties used${room ? `, room for ${room}` : ''}`} />
              {!room && <span className={`${s.chip} ${s.gray}`}>Full</span>}
              <input type="radio" name="target-agent" value={agent.user_id} aria-label={agent.name} checked={target === agent.user_id} disabled={!room}
                onChange={() => { setTarget(agent.user_id); setConflict(false); setConfirmationError(''); attempt.current = null }} />
            </label>
          })}</div>
          {!candidates.length && <p className={s.muted}>No other active agent can take these properties. Invite an agent first.</p>}
        </fieldset>}
        {ready && request.isLoading && <LinesSkeleton label="Loading preview" />}
        {Boolean(previewError) && <PortfolioError retry={refreshPreview}>{brokerageErrorCode(previewError) === 'agent_property_limit_reached'
          ? 'Target agent’s allocation is full' : brokerageError(previewError, 'Could not load the preview.')}</PortfolioError>}
        {Boolean(blockers.length) && <section className={p.blockerBox}>
          <h3>Will wait for {blockers.reduce((count, item) => count + item.count, 0)} things to finish</h3>
          <BlockerList blockers={blockers} />
          <p>The change stays &apos;Pending&apos; until these finish. Viano rechecks every minute.</p>
        </section>}
        {current && <section className={p.next}><strong>What happens next</strong><ul>{consequences.map(line => <li key={line}>{line}</li>)}</ul></section>}
        <label className={p.field} htmlFor="broker-operation-reason">Reason
          <textarea id="broker-operation-reason" className={s.input} required maxLength={500} rows={3} value={reason} disabled={busy}
            aria-describedby="broker-operation-counter" onChange={event => setReason(event.target.value)} />
        </label>
        <p className={s.muted} id="broker-operation-counter">{reason.length} / 500 · shown in your activity history</p>
        {confirmationError && <div ref={errorRef}><PortfolioError>{confirmationError}{conflict && <button type="button" className={s.button} onClick={refreshPreview}>Refresh preview</button>}</PortfolioError></div>}
      </div>
      <footer className={p.previewFooter}>
        <button type="button" className={s.button} onClick={close} disabled={busy}>Cancel</button>
        <button className={`${s.button} ${s.primary}`} disabled={!current || !!previewError || request.isLoading || busy || conflict || !reason.trim()}>
          {busy ? 'Confirming…' : action === 'store' ? `Store ${amount}` : chosen ? `${action === 'activate' ? 'Reactivate' : 'Move'} ${amount} ${action === 'activate' ? 'for' : 'to'} ${chosen.name}` : 'Choose an agent'}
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
    : pending ? result.blockers.length ? `Started. Waiting on ${blockerLabel(result.blockers[0].code)}.` : 'Started. Review progress in Activity.'
      : 'The change could not be completed.'
  return <div className={p.toast} role="status"><p>{message}</p>{pending && <Link href="/broker/activity">Activity</Link>}
    <button className={s.iconButton} aria-label="Dismiss notification" onClick={onDismiss}>×</button></div>
}
