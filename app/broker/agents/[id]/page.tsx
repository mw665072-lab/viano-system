import BrokerAgentDesk from '@/components/broker/broker-agent-desk'
export default async function Page({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return <BrokerAgentDesk key={id} agentId={id} /> }
