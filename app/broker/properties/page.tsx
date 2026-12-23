import { Suspense } from 'react'
import BrokerProperties from '@/components/broker/broker-properties'
import { BrokerPropertiesSkeleton } from '@/components/skeletons/broker'

export default function Page() {
  return <Suspense fallback={<BrokerPropertiesSkeleton />}><BrokerProperties /></Suspense>
}
