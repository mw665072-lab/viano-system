import { Suspense } from 'react'
import BrokerTouchpoints from '@/components/broker/broker-touchpoints'
import { BrokerTouchpointsSkeleton } from '@/components/skeletons/broker'

export default function Page() {
  return <Suspense fallback={<BrokerTouchpointsSkeleton />}><BrokerTouchpoints /></Suspense>
}
