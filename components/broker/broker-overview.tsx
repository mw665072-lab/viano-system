'use client'

import Link from 'next/link'
import { Archive, Building2, CalendarDays, House, TriangleAlert, UserRound, Users } from 'lucide-react'
import { brokerAPI, type Agent } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { blockerLabel, daysAgo, operationLabel } from './broker-copy'
import { PortfolioError, usePortfolioAgents } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import { ClientHome, LimitRow, Meter, Person, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import { BrokerOverviewSkeleton } from '@/components/skeletons/broker'
import { LinesSkeleton } from '@/components/skeletons/pages'

const ROSTER_ROWS = 4
const busiestFirst = (a: Agent, b: Agent) => b.overdue_count - a.overdue_count || b.due_count - a.due_count || b.clients - a.clients

function Stat({ icon: Icon, label, value, limit, note }: { icon: typeof Users; label: string; value: number; limit?: number; note: string }) {
  return <article className={`${s.card} ${s.stat}`}><h2 className={s.label}><Icon size={17} aria-hidden />{label}</h2>
    <p className={s.value}>{value.toLocaleString()}{limit != null && <span> of {limit.toLocaleString()}</span>}</p>
    {limit != null && <Meter label={label} used={value} limit={limit} />}
    <p className={s.muted}>{note}</p></article>
}

export default function BrokerOverview() {
  const { membership, billing, billingRequest, overviewRequest: request, pending } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const first = pending[0]
  const firstProperty = first?.property_ids[0]
  const property = useKeyedRequest(first?.property_ids.length === 1 && firstProperty ? `${bid}:${firstProperty}` : null,
    () => brokerAPI.detail(bid, firstProperty!)).data
  const team = usePortfolioAgents(bid)
  const names = new Map(team.data?.map(agent => [agent.user_id, agent.name]))
  const overview = request.data
  if (request.error || billingRequest.error) return <div className={`${s.card} ${s.error}`} role="alert">Couldn&apos;t load your brokerage. <button className={s.button} onClick={() => billingRequest.error ? billingRequest.retry() : request.retry()}>Try again</button></div>
  if (!overview || !billing) return <BrokerOverviewSkeleton />

  const active = Boolean(billing.subscription?.active && overview.seat_limit > 0)
  const source = first?.source_user_ids?.length === 1 ? names.get(first.source_user_ids[0]) : undefined
  const target = first?.target_user_id ? names.get(first.target_user_id) : undefined
  const agents = team.data?.filter(agent => agent.active && agent.agent_seat) ?? []
  const inUse = overview.active_properties + overview.pending_properties

  return <>
    {first && <section className={`${s.card} ${s.pending}`} aria-label="Pending operation"><StatusBadge status="pending" />
      <p>{operationLabel[first.action] ?? 'Change'} of {property?.name ?? `${first.property_ids.length} ${first.property_ids.length === 1 ? 'property' : 'properties'}`}
        {source && target ? ` (${source} → ${target})` : target ? ` to ${target}` : ''}
        {first.blockers.length ? <> is waiting on: {first.blockers.map(item => `${blockerLabel(item.code)} (${item.count})`).join(', ')}.</> : ' is pending.'}
      </p><Link className={s.button} href="/broker/activity">View activity</Link>
    </section>}
    {!active ? <section className={`${s.card} ${s.noPlan}`}>
      <span className={s.emptyIcon}><Building2 size={30} aria-hidden /></span>
      <h2>Choose a plan to get started.</h2>
      <p>Your plan sets how many agents and properties the company can have.</p>
      <Link className={`${s.button} ${s.primary}`} href="/broker/plans">Choose a plan</Link>
    </section> : <>
      <section aria-label="Brokerage statistics" className={s.stats}>
        <Stat icon={Users} label="Agent seats" value={overview.seats_reserved} limit={overview.seat_limit} note={`${overview.active_agents} active, ${overview.pending_invitations} invited`} />
        <Stat icon={House} label="Active properties" value={inUse} limit={overview.property_limit} note={overview.pending_properties ? `${overview.pending_properties} pending change` : 'Counts toward your limit'} />
        <Stat icon={Archive} label="Stored properties" value={overview.stored_properties} note="Full history kept" />
        <Stat icon={UserRound} label="Clients" value={overview.clients} note={`Across ${overview.active_agents} ${overview.active_agents === 1 ? 'agent' : 'agents'}`} />
        <Stat icon={CalendarDays} label="Touchpoints due" value={overview.due_count} note="This month" />
        <Stat icon={TriangleAlert} label="Overdue" value={overview.overdue_count} note="From earlier months" />
      </section>
      <section className={`${s.card} ${s.section}`}>
        <div className={s.cardHead}><div><h2>Clients due for a check-in</h2><p className={s.muted}>Longest since an agent marked them contacted</p></div>
          <Link className={s.cardLink} href="/broker/touchpoints">Open touchpoints</Link></div>
        {overview.check_ins.length ? <table className={s.table}>
          <thead><tr>{['Client / property', 'Assigned agent', 'Last contact logged', 'Touchpoint'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{overview.check_ins.map(row => <tr key={row.property_id}>
            <td data-label="Client / property"><ClientHome name={row.client_name} address={row.address} /></td>
            <td data-label="Assigned agent">{names.get(row.user_id) ?? '—'}</td>
            <td data-label="Last contact logged">{daysAgo(row.last_contact_on)}</td>
            <td data-label="Touchpoint">{row.next_touchpoint?.title ?? '—'}{row.next_touchpoint?.overdue && <> <span className={`${s.chip} ${s.red}`}>Overdue</span></>}</td>
            <td><Link className={s.button} href={`/broker/properties/${encodeURIComponent(row.property_id)}`} aria-label={`View ${row.address}`}>View property</Link></td>
          </tr>)}</tbody></table> : <p className={s.muted}>No one is due for a check-in this month.</p>}
      </section>
      <div className={s.split}>
        <section className={`${s.card} ${s.section}`}>
          <div className={s.cardHead}><div><h2>Agent roster</h2><p className={s.muted}>{agents.length > ROSTER_ROWS ? `${ROSTER_ROWS} of ${agents.length} agents, most overdue first` : 'Touchpoints due this month'}</p></div>
            <Link className={s.cardLink} href="/broker/agents">View all agents</Link></div>
          {team.error ? <PortfolioError retry={() => void team.refresh()}>Could not load your agents.</PortfolioError>
            : !team.data ? <LinesSkeleton label="Loading agents" rows={4} />
            : !agents.length ? <p className={s.muted}>Invite your first agent to see their work here.</p> : <table className={`${s.table} ${s.rosterTable}`}>
              <thead><tr>{['Agent', 'Clients', 'Due', 'Overdue', 'Last contact'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{[...agents].sort(busiestFirst).slice(0, ROSTER_ROWS).map(agent => <tr key={agent.user_id}>
                <td data-label="Agent"><Person name={agent.name} /></td><td data-label="Clients">{agent.clients}</td><td data-label="Due">{agent.due_count}</td>
                <td data-label="Overdue">{agent.overdue_count}</td><td data-label="Last contact">{daysAgo(agent.last_contact_on)}</td>
                <td><Link className={s.button} href={`/broker/agents/${encodeURIComponent(agent.user_id)}`} aria-label={`View ${agent.name}'s desk`}>View desk</Link></td>
              </tr>)}</tbody></table>}
        </section>
        <section className={`${s.card} ${s.section}`}><h2>Plan limits</h2><p className={s.muted}>What your brokerage has left</p>
          <div className={s.limits}>
            <LimitRow label="Seats in use" used={overview.seats_reserved} limit={overview.seat_limit} />
            <LimitRow label="Properties in use" used={inUse} limit={overview.property_limit} />
            <LimitRow label="Allocated to agents" used={overview.allocated_properties} limit={overview.property_limit} />
            <p className={s.muted}>Stored properties do not count toward the limit.{overview.billing_policy === 'individual_subscriptions' && ' Each agent pays for their own Viano plan.'}</p>
            <Link className={`${s.button} ${s.full}`} href="/broker/agents">Manage allocations</Link>
          </div>
        </section>
      </div>
    </>}
  </>
}
