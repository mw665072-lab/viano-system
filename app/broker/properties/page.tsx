import { Suspense } from 'react'
import BrokerProperties from '@/components/broker/broker-properties'

export default function Page() {
  return <Suspense fallback={<p role="status">Loading properties…</p>}><BrokerProperties /></Suspense>
}
