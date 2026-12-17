'use client'

import Link from 'next/link'
import { Building2, ChevronRight, History, ListTodo, UserPlus } from 'lucide-react'
import { brokerAPI } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { blockerLabel, brokerageDate, operationLabel } from './broker-copy'
import { useBrokerWorkspace } from './broker-shell'
import { StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'

const shortcuts = [
  ['Invite agent', '/broker/agents#invite', UserPlus],
  ['Review properties', '/broker/properties', Building2],
  ['Operations', '/broker/operations', ListTodo],
  ['History', '/broker/history', History],
] as const

function Usage({ label, used, limit }: { label: string; used: number; limit: number }) {
  return <article className={`${s.card} ${s.stat}`}><h2 className={s.label}>{label}</h2>
    <p className={s.value}>{used.toLocaleString()}<span> / {limit.toLocaleString()}</span></p>
    <div className={s.progress} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuenow={used}
      aria-valuemax={Math.max(used, limit, 1)} aria-valuetext={`${used} of ${limit}`}>
      <span style={{ width: `${limit > 0 ? Math.min(100, used / limit * 100) : 0}%` }} />
    </div>
  </article>
}

export default function BrokerOverview() {
  const { membership, billing, billingRequest, overviewRequest: request, pending } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const first = pending[0]
  const firstProperty = first?.property_ids[0]
  const parties = useKeyedRequest(first ? `${bid}:${first.operation_id}` : null, async () => {
    const property = firstProperty ? await brokerAPI.detail(bid, firstProperty).catch(() => null) : null
    const ids = new Set([property?.user_id, first?.target_user_id].filter((id): id is string => Boolean(id)))
    const names = new Map<string, string>()
    for (let offset = 0; ids.size; offset += 50) {
      const { items } = await brokerAPI.agents(bid, offset)
      for (const agent of items) if (ids.delete(agent.user_id)) names.set(agent.user_id, agent.name)
      if (items.length < 50) break
    }
    return { property, source: property ? names.get(property.user_id) : undefined, target: first?.target_user_id ? names.get(first.target_user_id) : undefined }
  })
  const overview = request.data
  if (request.error || billingRequest.error) return <div className={`${s.card} ${s.error}`} role="alert">Couldn&apos;t load your brokerage. <button className={s.button} onClick={() => billingRequest.error ? billingRequest.retry() : request.retry()}>Try again</button></div>
  if (!overview || !billing) return <div role="status" aria-label="Loading brokerage" className={s.stats}>{[0, 1, 2, 3].map(index => <div key={index} className={`${s.card} ${s.stat}`}><div className={s.skeleton} /><div className={s.skeleton} /></div>)}</div>

  const subscription = billing.subscription
  const active = Boolean(subscription?.active && overview.seat_limit > 0)
  const plan = billing.plans.find(item => item.slug === subscription?.plan)
  const property = parties.data?.property
  const source = parties.data?.source
  const target = parties.data?.target
  const price = plan?.monthly_price_cents ?? subscription?.monthly_price_cents

  return <>
    {!active ? <section className={`${s.card} ${s.noPlan}`}>
      <span className={s.emptyIcon}><Building2 size={30} aria-hidden /></span>
      <h2>Choose a plan to get started.</h2>
      <p>Your plan sets how many agents and properties the company can have.</p>
      <Link className={`${s.button} ${s.primary}`} href="/broker/plans">Choose a plan</Link>
    </section> : <>
      <section aria-label="Brokerage statistics" className={s.stats}>
        <Usage label="Seats" used={overview.seats_reserved} limit={overview.seat_limit} />
        <Usage label="Allocated" used={overview.allocated_properties} limit={overview.property_limit} />
        <article className={`${s.card} ${s.stat}`}><h2 className={s.label}>Portfolio</h2>
          <p className={s.portfolioSummary}><span><strong>{overview.active_properties}</strong> active</span><span><strong>{overview.pending_properties}</strong> pending</span><span><strong>{overview.stored_properties}</strong> stored</span></p>
        </article>
        <article className={`${s.card} ${s.stat}`}><h2 className={s.label}>Funding</h2>
          <p className={s.payer}>{overview.billing_policy === 'brokerage_funded' ? 'Brokerage-funded' : 'Agent-funded'}</p>
        </article>
      </section>
      <div className={s.bottom}>
        <section className={`${s.card} ${s.plan}`}><h2>Your plan</h2>
          <p className={s.planName}>{plan?.name ?? subscription?.plan ?? 'Brokerage plan'}</p>
          {price != null && <p className={s.price}>{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(price / 100)} / month</p>}
          {subscription?.mode === 'test' && <span className={`${s.chip} ${s.amber}`}>Test plan — no payment</span>}
          {subscription?.current_period_end && <p className={s.muted}>Ends {brokerageDate(subscription.current_period_end)}</p>}
          <Link className={s.button} href="/broker/plans">Manage plan</Link>
        </section>
        <section className={`${s.card} ${s.shortcuts}`}><h2>Shortcuts</h2>{shortcuts.map(([label, href, Icon]) =>
          <Link key={href} href={href}><Icon size={18} aria-hidden /><strong>{label}</strong><ChevronRight size={18} aria-hidden /></Link>)}</section>
      </div>
    </>}
    {first && <section className={`${s.card} ${s.pending}`} aria-label="Pending operation"><StatusBadge status="pending" />
      <p>{operationLabel[first.action] ?? 'Change'} of {first.property_ids.length === 1 && property?.name ? property.name : `${first.property_ids.length} ${first.property_ids.length === 1 ? 'property' : 'properties'}`}
        {source && target ? ` (${source} → ${target})` : target ? ` to ${target}` : ''}
        {first.blockers.length ? <> is waiting on: {first.blockers.map(item => `${blockerLabel(item.code)} (${item.count})`).join(', ')}.</> : ' is pending.'}
      </p><Link className={s.button} href="/broker/operations">View operations</Link>
    </section>}
  </>
}
