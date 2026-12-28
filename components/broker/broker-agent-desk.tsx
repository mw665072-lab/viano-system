'use client'

import Link from 'next/link'
import { brokerAPI } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { daysAgo } from './broker-copy'
import { PortfolioError } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import { TouchpointTable } from './broker-touchpoints'
import { ClientHome, Meter, PageHeading, ReadOnlyBadge, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import { BrokerDeskSkeleton } from '@/components/skeletons/broker'

const ROWS = 5

export default function BrokerAgentDesk({ agentId }: { agentId: string }) {
  const { membership } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const request = useKeyedRequest(`${bid}:${agentId}`, async () => {
    const [agent, overdue, due, clients] = await Promise.all([
      brokerAPI.agent(bid, agentId), brokerAPI.touchpoints(bid, 'overdue', agentId, '', 0, ROWS),
      brokerAPI.touchpoints(bid, 'due', agentId, '', 0, ROWS), brokerAPI.properties(bid, '', '', agentId, 0, ROWS),
    ])
    return { agent, clients, touchpoints: [...overdue.items, ...due.items].slice(0, ROWS) }
  })
  if (request.error) return <PortfolioError retry={request.retry}>Could not load this agent&apos;s desk.</PortfolioError>
  if (!request.data) return <BrokerDeskSkeleton />
  const { agent, clients, touchpoints } = request.data
  const inUse = agent.active_properties + agent.pending_properties
  const query = `agent=${encodeURIComponent(agent.user_id)}`
  const stats: [label: string, value: number, note: string, limit?: number][] = [
    ['Clients', agent.clients, `Last contact: ${agent.last_contact_on ? daysAgo(agent.last_contact_on).toLowerCase() : 'none logged'}`],
    ['Active properties', inUse, `${Math.max(0, agent.property_limit - inUse)} left in allocation`, agent.property_limit],
    ['Stored properties', agent.stored_properties, 'Full history kept'],
    ['Touchpoints due', agent.due_count, 'This month'],
    ['Overdue', agent.overdue_count, 'From earlier months'],
  ]
  return <>
    <PageHeading crumb={<><Link href="/broker/agents">Agents</Link> / {agent.name}</>} title={`${agent.name}’s desk`}
      subtitle={agent.active ? `Only ${agent.name} can edit these records or contact these clients.` : `${agent.name} is no longer on the team.`}>
      <ReadOnlyBadge />{agent.active && agent.agent_seat && <Link className={s.button} href={`/broker/agents/${encodeURIComponent(agent.user_id)}/reassign`}>Reassign clients</Link>}
    </PageHeading>
    <section aria-label="Agent statistics" className={`${s.stats} ${s.statsFive}`}>{stats.map(([label, value, note, limit]) => <article key={label} className={`${s.card} ${s.stat}`}>
      <h2 className={s.label}>{label}</h2><p className={s.value}>{value.toLocaleString()}{limit != null && <span> of {limit.toLocaleString()}</span>}</p>
      {limit != null && <Meter label={label} used={value} limit={limit} />}<p className={s.muted}>{note}</p></article>)}</section>
    <section className={`${s.card} ${s.section}`}>
      <div className={s.cardHead}><div><h2>Touchpoints</h2><p className={s.muted}>Overdue first, then what is due this month</p></div>
        <Link className={s.cardLink} href={`/broker/touchpoints?${query}`}>View all touchpoints</Link></div>
      {touchpoints.length ? <TouchpointTable items={touchpoints} view={false} /> : <p className={`${s.muted} mt-4`}>Nothing due or overdue this month.</p>}
    </section>
    <section className={`${s.card} ${s.section}`}>
      <div className={s.cardHead}><div><h2>Clients</h2><p className={s.muted}>{clients.items.length} of {clients.total} {clients.total === 1 ? 'property' : 'properties'}</p></div>
        <Link className={s.cardLink} href={`/broker/properties?${query}`}>View all clients</Link></div>
      {clients.items.length ? <table className={s.table}>
        <thead><tr>{['Client / property', 'Last contact logged', 'Status'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{clients.items.map(row => <tr key={row.property_id}>
          <td data-label="Client / property"><ClientHome name={row.client_name} address={row.address || row.name} /></td>
          <td data-label="Last contact logged">{daysAgo(row.last_contact_on)}</td><td data-label="Status"><StatusBadge status={row.status} /></td>
          <td><Link className={s.button} href={`/broker/properties/${encodeURIComponent(row.property_id)}`} aria-label={`View ${row.address || row.name}`}>View property</Link></td>
        </tr>)}</tbody></table> : <p className={`${s.muted} mt-4`}>No properties yet.</p>}
    </section>
  </>
}
