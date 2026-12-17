import { Suspense } from 'react'
import SignupFlow from '@/components/auth/signup-flow'

export default function Page() {
  return <Suspense fallback={<p role="status">Loading verification…</p>}><SignupFlow verify /></Suspense>
}
