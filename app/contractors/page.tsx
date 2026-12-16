import { pageMetadata } from '@/lib/page-meta'
import { ContractorsWorkspace } from '@/components/contractors/workspace'

export const metadata = pageMetadata('/contractors')

export default async function ContractorsPage({ searchParams }: { searchParams: Promise<{ client?: string | string[]; trade?: string | string[] }> }) {
  const { client, trade } = await searchParams
  return <ContractorsWorkspace key={JSON.stringify([client, trade])} initialClient={typeof client === 'string' ? client : ''} initialTrade={typeof trade === 'string' ? trade : ''} />
}
