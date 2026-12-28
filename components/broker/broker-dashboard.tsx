'use client'

import { useBrokerWorkspace } from './broker-shell'
import BrokerPlans from './broker-plans'
import BrokerPropertyDetail from './broker-property-detail'
import BrokerActivity from './broker-activity'
import BrokerSettings from './broker-settings'

export default function BrokerDashboard({ section, propertyId, onboarding = false, checkoutResult }: { section?: string; propertyId?: string; onboarding?: boolean; checkoutResult?: string }) {
  const { membership } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  if (propertyId) return <BrokerPropertyDetail key={propertyId} bid={bid} propertyId={propertyId} />
  switch (section) {
    case 'plans': return <BrokerPlans bid={bid} onboarding={onboarding} checkoutResult={checkoutResult} />
    case 'activity': return <BrokerActivity bid={bid} />
    default: return <BrokerSettings />
  }
}
