import { Suspense } from 'react'
import BrokerReassign from '@/components/broker/broker-reassign'
import { BrokerPropertiesSkeleton } from '@/components/skeletons/broker'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <Suspense fallback={<BrokerPropertiesSkeleton />}><BrokerReassign key={id} agentId={id} /></Suspense>
}
