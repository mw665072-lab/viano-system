import { Suspense } from 'react'
import BrokerAgents from '@/components/broker/broker-agents'
import { BrokerAgentsSkeleton } from '@/components/skeletons/broker'

export default function Page() {
  return <Suspense fallback={<BrokerAgentsSkeleton />}><BrokerAgents /></Suspense>
}
