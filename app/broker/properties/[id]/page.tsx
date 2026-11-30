import BrokerDashboard from '@/components/broker/broker-dashboard'
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <BrokerDashboard section='properties' propertyId={id} /> }
