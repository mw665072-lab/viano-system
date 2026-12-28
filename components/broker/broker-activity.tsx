'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { brokerAPI, type AuditEvent, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { blockerLabel, brokerageDate, brokerageError } from './broker-copy'
import { historyActions } from './broker-history'
import { PAGE_SIZE, PortfolioError, PortfolioPager, usePortfolioAgents } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerHistorySkeleton } from '@/components/skeletons/broker'

const verbs: Record<string, string> = { store: 'Store', activate: 'Reactivate', reassign: 'Move' }
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

function change(event: AuditEvent) {
  const action = historyActions[event.action]
  const detail = event.action === 'invite' ? text(event.details?.email)
    : event.action === 'allocation' && typeof event.details?.property_limit === 'number' ? `${event.details.property_limit} properties`
    : event.property ? [event.property.client_name, event.property.address].filter(Boolean).join(', ') : ''
  return { title: action ? action[0].toUpperCase() + action.slice(1) : 'Updated the brokerage', detail }
}

function PendingChanges({ bid, pending, names, onSettled }: { bid: string; pending: Operation[]; names: ReadonlyMap<string, string>; onSettled: () => void }) {
  const [checking, setChecking] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const lock = useRef(false)

  async function check(operation: Operation) {
    if (lock.current) return
    lock.current = true
    setChecking(operation.operation_id)
    setError('')
    setNotice('')
    try {
      const result = await brokerAPI.retry(bid, operation.operation_id)
      setNotice(result.state === 'completed' ? 'Done. The change is complete.' : 'Still waiting. Viano checks again every minute.')
      window.dispatchEvent(new Event('viano:broker-operations-changed'))
      if (result.state === 'completed') onSettled()
    } catch (failure) { setError(brokerageError(failure, 'Could not check this change. Try again.')) }
    finally { setChecking(''); lock.current = false }
  }

  return <section className={`${s.card} ${s.section}`} aria-label="Pending changes"><h2>Pending changes</h2>
    <p className={s.muted}>{pending.length ? `${pending.length} in progress. Viano checks each one every minute.` : 'Nothing is waiting.'}</p>
    {error && <PortfolioError>{error}</PortfolioError>}
    {notice && <p role="status" className={`${s.note} mt-4`}>{notice}</p>}
    {!!pending.length && <table className={s.table}>
      <thead><tr>{['Change', 'Waiting on', 'Started'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{pending.map(operation => {
        const count = operation.property_ids.length
        const label = `${count} ${count === 1 ? 'property' : 'properties'}`
        const target = operation.target_user_id ? names.get(operation.target_user_id) ?? 'another agent' : ''
        const from = operation.source_user_ids?.map(id => names.get(id)).filter(Boolean).join(', ')
        return <tr key={operation.operation_id}>
          <td data-label="Change"><strong>{verbs[operation.action] ?? 'Change'} {count === 1 ? <Link className={p.inlineLink} href={`/broker/properties/${encodeURIComponent(operation.property_ids[0])}`}>{label}</Link> : label}{target && ` ${operation.action === 'activate' ? 'for' : 'to'} ${target}`}</strong>
            {from && <p className={s.muted}>From {from}</p>}</td>
          <td data-label="Waiting on">{operation.blockers.length ? <ul>{operation.blockers.map(item => <li key={item.code}>{blockerLabel(item.code)} ({item.count})</li>)}</ul> : 'Final checks'}</td>
          <td data-label="Started"><time dateTime={operation.created_at}>{brokerageDate(operation.created_at)}</time></td>
          <td><button className={s.button} disabled={!!checking} onClick={() => void check(operation)}>{checking === operation.operation_id ? 'Checking…' : 'Check now'}</button></td>
        </tr>
      })}</tbody>
    </table>}
  </section>
}

export default function BrokerActivity({ bid }: { bid: string }) {
  const { pending } = useBrokerWorkspace()
  const [offset, setOffset] = useState(0)
  const request = useKeyedRequest(`${bid}:${offset}`, () => brokerAPI.audit(bid, offset))
  const { data: agents } = usePortfolioAgents(bid)
  const names = new Map(agents?.map(agent => [agent.user_id, agent.name]))
  // A change that settles on its own adds to the history below.
  const { refresh } = request
  const waiting = pending.map(operation => operation.operation_id).join()
  const seen = useRef(waiting)
  useEffect(() => {
    if (seen.current === waiting) return
    seen.current = waiting
    refresh()
  }, [refresh, waiting])

  return <>
    <PendingChanges bid={bid} pending={pending} names={names} onSettled={refresh} />
    {request.error ? <PortfolioError retry={request.retry}>Could not load brokerage history.</PortfolioError> : !request.data ? <BrokerHistorySkeleton /> :
      <section className={`${s.card} ${s.section}`} aria-label="History"><h2>History</h2><p className={s.muted}>Newest first</p>
        {request.data.items.length ? <table className={s.table}>
          <thead><tr>{['Date', 'Change', 'Reason', 'By'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{request.data.items.map((event, index) => {
            const { title, detail } = change(event)
            const date = event.created_at ?? event.date ?? ''
            return <tr key={event.event_id ?? index}>
              <td data-label="Date"><time dateTime={date}>{brokerageDate(date)}</time></td>
              <td data-label="Change">{title}{detail && <p className={s.muted}>{detail}</p>}</td>
              <td data-label="Reason">{text(event.details?.reason) || '—'}</td>
              <td data-label="By">{names.get(event.actor_id) ?? 'A former team member'}</td>
            </tr>
          })}</tbody></table> : <p className={`${s.muted} mt-4`}>No history yet.</p>}
        <PortfolioPager offset={offset} hasNext={request.data.items.length === PAGE_SIZE} onChange={setOffset} labels={['Newer', 'Older']} />
      </section>}
  </>
}
