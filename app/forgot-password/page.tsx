import { Suspense } from 'react'
import PasswordRecovery from '@/components/auth/password-recovery'
import AgentAuthShell from '@/components/auth/agent-auth-shell'

export default function Page() {
  return <Suspense fallback={<AgentAuthShell><p role="status">Loading recovery…</p></AgentAuthShell>}><PasswordRecovery /></Suspense>
}
