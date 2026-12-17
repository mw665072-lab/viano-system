import { pageMetadata } from '@/lib/page-meta'
import { StatusCard } from '@/components/status-pages/status-card'
export const metadata = pageMetadata('/shield')
// This repository has no Shield entitlement or enabled implementation yet.
export default function ShieldPage() { return <StatusCard kind="shield" /> }
