"use client"
import { useCallback, useState } from 'react'
import Link from 'next/link'
import { brokerAPI, type BrokeragePlan } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
const box = 'border rounded-xl p-5 space-y-4'
const button = 'rounded-lg bg-orange-600 text-white p-3 disabled:opacity-50'
export default function BrokerPlans({ bid }: { bid: string }) {
  const fetcher = useCallback(() => brokerAPI.billing(bid), [bid])
  const request = useKeyedRequest(bid, fetcher)
  const [selected, setSelected] = useState<BrokeragePlan | null>(null)
  const [revision, setRevision] = useState(0)
  const [seats, setSeats] = useState('30')
  const [properties, setProperties] = useState('600')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cancel, setCancel] = useState(false)
  async function run(fn: () => Promise<unknown>) { setBusy(true); setError(''); setNotice(''); try { await fn(); request.refresh(); window.dispatchEvent(new Event('viano:billing-changed')) } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); request.refresh() } finally { setBusy(false) } }
  if (request.error) return <p role="alert">Plans could not be loaded. <button onClick={request.retry}>Retry</button></p>
  if (!request.data) return <p>Loading brokerage plans...</p>
  const data = request.data, sub = data.subscription
  return <section className="space-y-6"><h2 className="text-2xl font-semibold">Brokerage plans</h2><p>The company covers paid features for active agent seats. Each agent works within the allocation you assign; membership does not share personal properties automatically.</p>
    <p className="border border-amber-400 rounded-lg p-4">Test pricing only. No card is charged and no automatic renewal occurs. {data.test_mode ? 'Test activations last 30 days.' : 'Test activation is disabled in this environment.'} Live checkout is not available yet.</p>
    {sub?.plan && <div className={box}><p>Current plan: <strong className="capitalize">{sub.plan}</strong>: {sub.active ? 'Active' : 'Inactive'}</p>{sub.current_period_end && <p>Access through {new Date(sub.current_period_end).toLocaleString()}</p>}{sub.cancel_at_period_end ? <p>Cancellation recorded. Access remains until the end of the current period.</p> : sub.active && <button className="underline min-h-11" onClick={() => { setCancel(true); setRevision(sub.revision) }}>Cancel plan</button>}{cancel && <div><p>Keep access until the current period ends and record cancellation?</p><button className={button} disabled={busy} onClick={() => run(async () => { await brokerAPI.cancelPlan(bid, revision); setCancel(false); setNotice('Cancellation recorded.') })}>Confirm cancellation</button><button className="p-3" onClick={() => setCancel(false)}>Keep plan</button></div>}<Link className="underline block" href="/broker/agents">Manage agents and invitations</Link></div>}
    <div className="grid md:grid-cols-3 gap-4">{data.plans.map(plan => <article className={box} key={plan.slug}><h3 className="text-xl font-semibold">{plan.name}</h3><p className="text-2xl">${(plan.monthly_price_cents / 100).toFixed(0)}<span className="text-base"> / month (test price)</span></p><p>{plan.seats} agent seats / {plan.properties} properties</p><button className={button} disabled={!data.test_mode || busy} onClick={() => { setSelected(plan); setRevision(sub?.revision ?? 0); setCancel(false) }}>Choose {plan.name}</button></article>)}</div>
    {selected && <section className={box} aria-label="Confirm test plan"><h3>Activate {selected.name} for testing?</h3><p>{selected.seats} seats and {selected.properties} properties. No payment will be taken. Existing allocations must fit the new limits.</p><button className={button} disabled={busy} onClick={() => run(async () => { await brokerAPI.activateTestPlan(bid, selected.slug, revision); setSelected(null); setNotice('Test plan activated. You can now invite your agents.') })}>Confirm test activation</button><button className="p-3" onClick={() => setSelected(null)}>Cancel</button></section>}
    <form className={box} onSubmit={e => { e.preventDefault(); void run(async () => { await brokerAPI.requestQuote(bid, Number(seats), Number(properties), notes); setNotice('Custom plan request saved for review. No subscription or payment has been created.') }) }}><h3 className="text-xl font-semibold">Custom plan</h3><p>Tell us the capacity your company needs. A quote request does not change your current access.</p><label className="block">Agent seats<input className="border rounded p-3 block w-full" type="number" min={1} max={100000} required value={seats} onChange={e => setSeats(e.target.value)} /></label><label className="block">Property capacity<input className="border rounded p-3 block w-full" type="number" min={1} max={1000000} required value={properties} onChange={e => setProperties(e.target.value)} /></label><label className="block">Requirements<textarea className="border rounded p-3 block w-full" maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></label><button className={button} disabled={busy || data.quotes.some(q => q.status === 'requested')}>Request a custom quote</button>{data.quotes.map(q => <p key={q.request_id}>Request {q.request_id}: {q.seats} seats, {q.properties} properties: {q.status}</p>)}</form>
    {error && <p role="alert" className="text-red-600">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>
}
