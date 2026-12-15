'use client'

import { useBrokerWorkspace } from './broker-shell'
import BrokerAgents from './broker-agents'
import BrokerPlans from './broker-plans'
import BrokerPropertyDetail from './broker-property-detail'
import BrokerOperations from './broker-operations'
import BrokerHistory from './broker-history'
import BrokerSettings from './broker-settings'

export default function BrokerDashboard({ section, propertyId, onboarding = false, checkoutResult }: { section?: string; propertyId?: string; onboarding?: boolean; checkoutResult?: string }) {
  const { membership } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  if (propertyId) return <BrokerPropertyDetail key={propertyId} bid={bid} propertyId={propertyId} />
  switch (section) {
    case 'plans': return <BrokerPlans bid={bid} onboarding={onboarding} checkoutResult={checkoutResult} />
    case 'agents': return <BrokerAgents />
    case 'operations': return <BrokerOperations bid={bid} />
    case 'history': return <BrokerHistory bid={bid} />
    default: return <BrokerSettings />
  }
}
