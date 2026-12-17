import BrokerDashboard from '@/components/broker/broker-dashboard'
export default async function Page({ searchParams }: { searchParams: Promise<{ onboarding?: string; checkout?: string }> }) {
  const params = await searchParams
  return <BrokerDashboard section="plans" onboarding={params.onboarding === '1'} checkoutResult={params.checkout} />
}
