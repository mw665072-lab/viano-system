'use client'

import Link from 'next/link'
import { useBrokerWorkspace } from './broker-shell'
import { PortfolioError, usePortfolioAgents } from './broker-portfolio-ui'
import s from './broker-overview.module.css'
import p from './broker-billing.module.css'
import { LinesSkeleton } from '@/components/skeletons/pages'
import { BrokerSettingsSkeleton } from '@/components/skeletons/broker'

export default function BrokerSettings() {
  const { membership, overviewRequest } = useBrokerWorkspace()
  const team = usePortfolioAgents(membership.brokerage_id)
  const company = overviewRequest.data
  const brokers = team.data?.filter(agent => agent.active && agent.role === 'broker') ?? []
  const legacy = company?.billing_policy === 'individual_subscriptions'
  const plan = <Link className={p.link} href="/broker/plans">Change your plan</Link>

  if (overviewRequest.error) return <PortfolioError retry={overviewRequest.retry}>Could not load brokerage settings.</PortfolioError>
  if (!company) return <BrokerSettingsSkeleton />
  return <section className={`${s.card} ${p.card}`} aria-labelledby="company-settings">
    <h2 id="company-settings">Company settings</h2>
    <dl className={p.settings}>
      <div><dt>Company name</dt><dd><strong>{company.name}</strong><span className={s.muted}>Contact Viano to change</span></dd></div>
      <div><dt>Agent seats</dt><dd><strong>{company.seat_limit}</strong>{plan}</dd></div>
      <div><dt>Property limit</dt><dd><strong>{company.property_limit}</strong>{plan}</dd></div>
      <div><dt>Brokers</dt><dd>{team.error ? <PortfolioError retry={() => void team.refresh()}>Could not load brokers.</PortfolioError>
        : !team.data ? <LinesSkeleton label="Loading brokers" rows={1} /> : <ul>{brokers.map(broker => <li key={broker.user_id}>{broker.name}</li>)}</ul>}
        <span className={s.muted}>A company always needs at least one broker</span></dd></div>
    </dl>
    <p className={s.muted}>These values are read-only here. Limits change through Plans &amp; billing.{legacy && ' For older companies set up by Viano, limits change through Viano.'}</p>
  </section>
}
