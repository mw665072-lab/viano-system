'use client'

import Link from 'next/link'
import { type ReactNode } from 'react'
import { useBrokerWorkspace } from './broker-shell'
import { PortfolioError, usePortfolioAgents } from './broker-portfolio-ui'
import s from './broker-overview.module.css'
import { LinesSkeleton } from '@/components/skeletons/pages'
import { BrokerSettingsSkeleton } from '@/components/skeletons/broker'

export default function BrokerSettings() {
  const { membership, overviewRequest } = useBrokerWorkspace()
  const team = usePortfolioAgents(membership.brokerage_id)
  const company = overviewRequest.data
  const brokers = team.data?.filter(agent => agent.active && agent.role === 'broker') ?? []
  const legacy = company?.billing_policy === 'individual_subscriptions'
  const plan = <Link className={s.button} href="/broker/plans">Change plan</Link>

  if (overviewRequest.error) return <PortfolioError retry={overviewRequest.retry}>Could not load brokerage settings.</PortfolioError>
  if (!company) return <BrokerSettingsSkeleton />
  const rows: [setting: string, value: ReactNode, use: string, action: ReactNode][] = [
    ['Brokerage name', company.name, '', 'Contact Viano to change'],
    ['Agent seats', company.seat_limit.toLocaleString(), `${company.active_agents} active, ${company.pending_invitations} invited`, plan],
    ['Active property limit', company.property_limit.toLocaleString(), `${(company.active_properties + company.pending_properties).toLocaleString()} used`, plan],
    ['Agent allocations', company.allocated_properties.toLocaleString(), `${Math.max(0, company.property_limit - company.allocated_properties).toLocaleString()} left to allocate`, <Link key="allocations" className={s.button} href="/broker/agents">Edit allocations</Link>],
    ['Brokers', team.error ? <PortfolioError key="error" retry={() => void team.refresh()}>Could not load brokers.</PortfolioError> : !team.data ? <LinesSkeleton key="loading" label="Loading brokers" rows={1} />
      : brokers.map(broker => broker.name).join(', '), '', 'At least one is required'],
  ]
  return <>
    <section className={`${s.card} ${s.section}`} aria-labelledby="company-settings">
      <h2 id="company-settings">Brokerage limits</h2>
      <p className={s.muted}>Limits come from your plan. Allocations are yours to set.{legacy && ' For older companies set up by Viano, limits change through Viano.'}</p>
      <table className={s.table}>
        <thead><tr>{['Setting', 'Current value', 'In use'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">How to change it</span></th></tr></thead>
        <tbody>{rows.map(([setting, value, use, action]) => <tr key={setting}><td data-label="Setting">{setting}</td><td data-label="Current value"><strong>{value}</strong></td>
          <td data-label="In use">{use || '—'}</td><td className={s.actionCell}>{action}</td></tr>)}</tbody>
      </table>
    </section>
    <p className={s.note}>A limit cannot go below what is already in use. Reassign or store properties first.</p>
  </>
}
