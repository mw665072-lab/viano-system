import { Suspense } from 'react'
import AgentAuthShell from '@/components/auth/agent-auth-shell'
import SignupFlow from '@/components/auth/signup-flow'

export default function Page() {
  return <Suspense fallback={<AgentAuthShell signup><p role="status">Loading verification…</p></AgentAuthShell>}><SignupFlow verify /></Suspense>
}
