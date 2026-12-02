"use client"
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authAPI } from '@/lib/api'
import { brokerAPI } from '@/lib/brokerages'
export default function RegisterCompany() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [verified, setVerified] = useState(false)
  const [ready, setReady] = useState(false)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { let live = true; Promise.all([authAPI.getUser(), brokerAPI.me()]).then(([user, context]) => {
    if (!live) return
    if (context.membership) { router.replace(context.membership.can_manage ? '/broker/plans' : '/broker/properties'); return }
    setVerified(Boolean(user.email_verified)); setReady(true)
  }).catch(e => { if (live) setError(e instanceof Error ? e.message : 'Could not load your account.') }); return () => { live = false } }, [router])
  async function run(fn: () => Promise<unknown>) { setBusy(true); setError(''); try { await fn() } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.') } finally { setBusy(false) } }
  return <main className="max-w-xl mx-auto p-6 space-y-5"><h1 className="text-2xl font-semibold">Register your brokerage</h1><p>Your verified account will administer a new company. Existing personal properties stay private until explicitly enrolled.</p>
    {error && <p role="alert">{error}</p>}
    {!ready ? <p>Checking your account...</p> : !verified ? <section className="space-y-4"><p>Verify your email before creating a brokerage.</p><button disabled={busy} className="border rounded-lg p-3" onClick={() => run(async () => { const res = await authAPI.sendEmailOTP(); if (!res.success) throw new Error(res.message); setSent(true) })}>Send email code</button>{sent && <><label className="block">Email verification code<input className="border p-3 w-full" value={code} maxLength={6} onChange={e => setCode(e.target.value)} /></label><button disabled={busy || !/^\d{6}$/.test(code)} onClick={() => run(async () => { const res = await authAPI.verifyEmailOTP({ code }); if (!res.email_verified) throw new Error(res.message); setVerified(true) })}>Verify email</button></>}</section> : <form className="space-y-4" onSubmit={e => { e.preventDefault(); void run(async () => { await brokerAPI.register(name.trim()); router.replace('/broker/plans') }) }}>
      <label className="block">Company name<input className="border rounded-lg p-3 w-full" required maxLength={200} value={name} onChange={e => setName(e.target.value)} /></label><button className="bg-orange-600 text-white rounded-lg p-3" disabled={busy || !name.trim()}>Create company</button>
    </form>}
  </main>
}
