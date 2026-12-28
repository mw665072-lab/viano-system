'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, Clock } from 'lucide-react'
import { brokerAPI } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { blockerLabel } from './broker-copy'
import { PortfolioError, usePortfolioAgents } from './broker-portfolio-ui'
import BrokerProperties from './broker-properties'
import { RemoveAgentButton } from './broker-remove-agent'
import { useBrokerWorkspace } from './broker-shell'
import { PageHeading } from './broker-ui'
import s from './broker-overview.module.css'
import { BrokerPropertiesSkeleton } from '@/components/skeletons/broker'

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`

/** Empty an agent's book by hand, then remove them. Nothing moves without a reviewed preview. */
export default function BrokerReassign({ agentId }: { agentId: string }) {
  const { membership, pending } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const router = useRouter()
  const team = usePortfolioAgents(bid)
  // Refetched when a pending change settles, so the counts and Remove follow it.
  const mine = pending.filter(operation => operation.source_user_ids?.includes(agentId))
  const request = useKeyedRequest(JSON.stringify([bid, agentId, mine.map(operation => operation.operation_id)]), () => brokerAPI.agent(bid, agentId))
  if (request.error) return <PortfolioError retry={request.retry}>Could not load this agent.</PortfolioError>
  const agent = request.data
  if (!agent) return <BrokerPropertiesSkeleton />
  const empty = agent.active && !agent.active_properties && !agent.pending_properties
  const stored = count(agent.stored_properties, 'stored property', 'stored properties')
  const remove = { bid, agent, primary: true, onRemoved: () => { void team.refresh(); router.push('/broker/agents') } }

  return <>
    <PageHeading crumb={<><Link href="/broker/agents">Agents</Link> / Reassign clients</>} title={`Reassign ${agent.name}’s clients`}
      subtitle={!agent.active ? `${agent.name} is no longer on the team.` : empty ? `No active clients left. ${stored}.`
        : `${count(agent.active_properties, 'active property', 'active properties')}, ${agent.pending_properties ? `${agent.pending_properties} pending change, ` : ''}${stored}. You can remove ${agent.name} once none are active.`}>
      <Link className={s.button} href="/broker/agents">Back to agents</Link>
      {agent.active && !empty && <RemoveAgentButton {...remove} disabled>Remove from team</RemoveAgentButton>}
    </PageHeading>
    {mine.map(operation => <section key={operation.operation_id} className={`${s.note} ${s.noteAmber}`} role="status"><Clock size={20} aria-hidden />
      <p><strong>{count(operation.property_ids.length, 'property is', 'properties are')} waiting to move.</strong>{' '}
        {operation.blockers.map(item => `${blockerLabel(item.code)} (${item.count})`).join(', ')}{operation.blockers.length ? '. ' : ''}Viano checks again every minute.</p>
      <Link className={s.button} href="/broker/activity">View activity</Link></section>)}
    {empty && <section className={`${s.card} ${s.finished}`}><span className={s.finishedIcon}><Check size={30} aria-hidden /></span>
      <h2>{agent.name} has no active clients</h2>
      <p>Removing them ends their access to the brokerage.{agent.stored_properties > 0 && ` Their ${stored} ${agent.stored_properties === 1 ? 'moves' : 'move'} to your read-only custody, where you can reactivate ${agent.stored_properties === 1 ? 'it' : 'them'} for another agent.`}</p>
      <RemoveAgentButton {...remove}>Remove {agent.name} from team</RemoveAgentButton></section>}
    {(!empty || agent.stored_properties > 0) && <BrokerProperties agentId={agentId} onChanged={request.refresh} />}
  </>
}
