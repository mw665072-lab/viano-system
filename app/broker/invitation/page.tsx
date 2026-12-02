'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { brokerAPI } from '@/lib/brokerages'

export default function InvitationPage() {
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ name: string; email: string; property_limit: number } | null>(null)
  useEffect(() => { const value = new URLSearchParams(window.location.hash.slice(1)).get('token'); if (value) { sessionStorage.setItem('brokerInvitationToken', value); window.history.replaceState(null, '', '/broker/invitation') }; setToken(value || sessionStorage.getItem('brokerInvitationToken') || '') }, [])
  return <main className="mx-auto max-w-xl p-6 space-y-5"><h1 className="text-2xl font-semibold">Join a brokerage</h1><p>Sign in using the verified email address that received the invitation. Joining does not share your existing personal properties; enrollment is a separate choice.</p>
    {accepted ? <><p role="status">Invitation accepted.</p><Link className="underline text-orange-600" href="/broker/properties">Open brokerage properties</Link></> : <>
      <p><Link className="underline" href="/login?next=%2Fbroker%2Finvitation">Sign in</Link> or <Link className="underline" href="/signup?next=%2Fbroker%2Finvitation">create an agent account</Link>, then return here to accept.</p>
      <label className="block">Invitation token<input className="mt-2 w-full border rounded-lg p-3" type="password" value={token} maxLength={100} onChange={e => { setToken(e.target.value); setPreview(null) }} autoComplete="off" /></label>
      {!preview ? <button className="min-h-11 border rounded-lg px-4 disabled:opacity-50" disabled={busy || token.length < 20} onClick={async () => { setBusy(true); setError(''); try { setPreview(await brokerAPI.invitationPreview(token)) } catch (e) { setError(e instanceof Error ? e.message : 'Could not review the invitation.') } finally { setBusy(false) } }}>Review invitation</button> : <section className="border rounded-lg p-4 space-y-3"><h2 className="font-semibold">Join {preview.name}?</h2><p>{preview.email} · {preview.property_limit} allocated properties</p><button className="min-h-11 bg-orange-600 text-white rounded-lg px-4 disabled:opacity-50" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await brokerAPI.accept(token); setAccepted(true); setToken(''); sessionStorage.removeItem('brokerInvitationToken'); window.history.replaceState(null, '', '/broker/invitation') } catch (e) { setError(e instanceof Error ? e.message : 'Could not accept the invitation.') } finally { setBusy(false) } }}>Accept invitation</button></section>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </>}
  </main>
}
