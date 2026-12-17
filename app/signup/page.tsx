import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import AgentSignup from '@/components/auth/agent-signup'
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  if (next?.split('?')[0] === '/broker/invitation') return <Suspense fallback={<p role="status">Loading signup…</p>}><AgentSignup /></Suspense>
  redirect('/sign-up')
}
