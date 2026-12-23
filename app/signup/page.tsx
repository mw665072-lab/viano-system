import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import AgentAuthShell from '@/components/auth/agent-auth-shell'
import AgentSignup from '@/components/auth/agent-signup'
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  if (next?.split('?')[0] === '/broker/invitation') return <Suspense fallback={<AgentAuthShell><p role="status">Loading signup…</p></AgentAuthShell>}><AgentSignup /></Suspense>
  redirect('/sign-up')
}
