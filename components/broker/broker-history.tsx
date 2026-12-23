'use client'

import { useState } from 'react'
import { brokerAPI, type AuditEvent } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate } from './broker-copy'
import { PAGE_SIZE, PortfolioError, PortfolioPager, usePortfolioAgents } from './broker-portfolio-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerHistorySkeleton } from '@/components/skeletons/broker'

const actions: Record<string, string> = {
  provision: 'created the brokerage',
  invite: 'created an agent invitation',
  revoke_invitation: 'revoked an invitation',
  accept_invitation: 'joined the brokerage',
  allocation: 'updated an agent’s allocation',
  auto_enroll: 'added a property automatically',
  enroll: 'enrolled a property',
  operation_requested: 'requested a property change',
  store: 'stored a property',
  activate: 'activated a property',
  reassign: 'reassigned a property',
  stored_custody: 'transferred custody of a stored property',
  remove_member: 'removed a team member',
  test_plan_activated: 'activated a test plan',
  test_plan_cancel_at_period_end: 'scheduled a test plan cancellation',
  custom_plan_requested: 'requested a custom plan',
  operator_configuration: 'updated the brokerage limits',
}
const reported = new Set<string>()

function HistoryRow({ entry, names }: { entry: AuditEvent; names: ReadonlyMap<string, string> }) {
  const action = actions[entry.action]
  const actor = names.get(entry.actor_id)
  const date = entry.created_at ?? entry.date
  const reason = entry.details?.reason
  const email = entry.action === 'invite' ? entry.details?.email : undefined
  const limit = entry.action === 'allocation' ? entry.details?.property_limit : undefined
  if (!action && process.env.NODE_ENV === 'development' && !reported.has(entry.action)) {
    reported.add(entry.action)
    console.info('Unmapped brokerage history event', entry.action)
  }
  return <li className={p.timelineRow}>
    {date ? <time dateTime={date}><span>{brokerageDate(date)}</span>{date.includes('T') && <span>{new Date(date.endsWith('Z') || /[+-]\d\d:\d\d$/.test(date) ? date : `${date}Z`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })} UTC</span>}</time> : <span />}
    <span className={p.timelineDot} aria-hidden />
    <div>
      <p>{action ? <><strong>{actor ?? 'A brokerage team member'}</strong> {action}</> : 'Updated the brokerage'}</p>
      {typeof reason === 'string' && reason.trim() && <blockquote className={p.historyDetail}>“{reason}”</blockquote>}
      {typeof email === 'string' && <p className={p.historyDetail}>{email}</p>}
      {typeof limit === 'number' && <p className={p.historyDetail}>{limit} properties</p>}
    </div>
  </li>
}

export function HistoryTimeline({ events, names }: { events: AuditEvent[]; names: ReadonlyMap<string, string> }) {
  return <ol className={p.timeline}>{events.map((entry, index) => <HistoryRow key={entry.event_id ?? index} entry={entry} names={names} />)}</ol>
}

export default function BrokerHistory({ bid }: { bid: string }) {
  const [offset, setOffset] = useState(0)
  const request = useKeyedRequest(`${bid}:${offset}`, () => brokerAPI.audit(bid, offset))
  const { data: agents } = usePortfolioAgents(bid)
  if (request.error) return <PortfolioError retry={request.retry}>Could not load brokerage history.</PortfolioError>
  if (!request.data) return <BrokerHistorySkeleton />
  return <section className={`${s.card} ${s.section}`} aria-label="Brokerage timeline">
    {!request.data.items.length ? <p className={s.muted}>No history yet.</p> :
      <HistoryTimeline events={request.data.items} names={new Map(agents?.map(agent => [agent.user_id, agent.name]))} />}
    <PortfolioPager offset={offset} hasNext={request.data.items.length === PAGE_SIZE} onChange={setOffset} labels={['Newer', 'Older']} />
  </section>
}
