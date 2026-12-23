'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { brokerAPI, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageError, operationLabel } from './broker-copy'
import { BlockerList, PAGE_SIZE, PortfolioError, PortfolioPager, usePortfolioAgents } from './broker-portfolio-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerOperationsSkeleton } from '@/components/skeletons/broker'

const states = {
  pending: { label: 'Pending', tone: s.amber },
  completed: { label: 'Completed', tone: s.green },
  failed: { label: 'Failed', tone: p.failed },
}

export default function BrokerOperations({ bid }: { bid: string }) {
  const [offset, setOffset] = useState(0)
  const [retrying, setRetrying] = useState('')
  const [error, setError] = useState('')
  const [checks, setChecks] = useState<Record<string, number>>({})
  const [now, setNow] = useState(() => Date.now())
  const retryLock = useRef(false)
  const request = useKeyedRequest(`${bid}:${offset}`, () => brokerAPI.operations(bid, offset))
  const { refresh } = request
  const { data: agents } = usePortfolioAgents(bid)
  const names = new Map(agents?.map(agent => [agent.user_id, agent.name]))
  useEffect(() => {
    function update() {
      setNow(Date.now())
      refresh()
      window.dispatchEvent(new Event('viano:broker-operations-changed'))
    }
    const timer = window.setInterval(update, 60_000)
    window.addEventListener('focus', update)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', update) }
  }, [refresh])

  async function retry(operation: Operation) {
    if (retryLock.current) return
    retryLock.current = true
    setRetrying(operation.operation_id)
    setError('')
    try {
      await brokerAPI.retry(bid, operation.operation_id)
      const time = Date.now()
      setChecks(previous => ({ ...previous, [operation.operation_id]: time }))
      setNow(time)
      refresh()
      window.dispatchEvent(new Event('viano:broker-operations-changed'))
    } catch (failure) { setError(brokerageError(failure, 'Could not retry this operation. Try again.')) }
    finally { setRetrying(''); retryLock.current = false }
  }

  if (request.error) return <PortfolioError retry={request.retry}>Could not load brokerage operations.</PortfolioError>
  if (!request.data) return <BrokerOperationsSkeleton />
  return <section className={`${s.card} ${p.tableCard}`} aria-label="Brokerage operations">
    {error && <PortfolioError>{error}</PortfolioError>}
    {!request.data.items.length ? <p className={p.empty}>No operations yet.</p> : <table className={`${s.table} ${p.operationsTable}`}>
      <thead><tr>{['Action', 'Properties', 'Target agent', 'State', 'Waiting on', 'Started', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{request.data.items.map(operation => {
        const state = states[operation.state as keyof typeof states] ?? { label: 'Unavailable', tone: s.stored }
        const checkedAt = checks[operation.operation_id] ?? (operation.last_rechecked_at ? Date.parse(operation.last_rechecked_at) : NaN)
        const count = operation.property_ids.length
        const pending = operation.state === 'pending'
        return <tr key={operation.operation_id} className={pending ? p.pendingRow : undefined}>
          <td data-label="Action"><strong>{operationLabel[operation.action] ?? 'Property change'}</strong></td>
          <td data-label="Properties">{count === 1 ? <Link className={p.textLink} href={`/broker/properties/${encodeURIComponent(operation.property_ids[0])}`}>1 property</Link> : `${count} properties`}</td>
          <td data-label="Target agent">{operation.target_user_id ? names.get(operation.target_user_id) ?? 'Unavailable' : '—'}</td>
          <td data-label="State"><span className={`${s.chip} ${state.tone}`}>{state.label}</span></td>
          <td data-label="Waiting on">{operation.blockers.length ? <BlockerList blockers={operation.blockers} /> : '—'}</td>
          <td data-label="Started"><time dateTime={operation.created_at}>{brokerageDate(operation.created_at)}</time>
            {pending && Number.isFinite(checkedAt) && <p className={s.muted}>Rechecked {Math.max(0, Math.floor((now - checkedAt) / 60_000))} min ago</p>}</td>
          <td>{pending && <button className={s.button} disabled={!!retrying} onClick={() => void retry(operation)}>
            {retrying === operation.operation_id ? 'Retrying…' : 'Retry now'}
          </button>}</td>
        </tr>
      })}</tbody>
    </table>}
    <p className={`${s.muted} ${p.tableNote}`}>Pending operations are rechecked automatically every minute. Properties stay &apos;Pending change&apos; until then.</p>
    <PortfolioPager offset={offset} hasNext={request.data.items.length === PAGE_SIZE} onChange={setOffset} />
  </section>
}
