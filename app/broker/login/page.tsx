import { Suspense } from 'react'
import AgentLogin from '@/components/auth/agent-login'
import AgentAuthShell from '@/components/auth/agent-auth-shell'

export default function Page() {
  return <Suspense fallback={<AgentAuthShell brokerage><p role="status">Loading login…</p></AgentAuthShell>}><AgentLogin brokerage /></Suspense>
}
