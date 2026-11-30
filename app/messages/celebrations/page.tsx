'use client'
import Link from 'next/link'
import { useCallback, useState } from 'react'
import { celebrationAPI, type CelebrationCandidate, type CelebrationPlanner } from '@/lib/celebrations'
import { useKeyedRequest } from '@/lib/use-keyed-request'

const input = 'w-full rounded-lg border border-gray-200 dark:border-white/20 bg-transparent p-3'
const button = 'min-h-11 px-4 py-2 rounded-lg bg-orange-500 text-white font-medium disabled:opacity-50'
const panel = 'rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a] p-5 space-y-4'

function Candidate({ candidate, clientId, disabled, onChanged }: { candidate: CelebrationCandidate; clientId: string; disabled: boolean; onChanged: () => void }) {
  const [text, setText] = useState(candidate.sample_text)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function add() {
    setBusy(true); setError('')
    try { await celebrationAPI.plan(clientId, candidate, text); onChanged() }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not plan the occasion.') }
    finally { setBusy(false) }
  }
  return <article className={panel}>
    <div><h3 className="font-semibold">{candidate.title}</h3><p className="text-sm text-gray-500">{candidate.starts_on}{candidate.ends_on !== candidate.starts_on ? ` to ${candidate.ends_on}` : ''} · {candidate.matched_interest}</p></div>
    <label className="block text-sm">Personal message<textarea className={`${input} mt-2`} rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} disabled={busy} /></label>
    <p className="text-xs text-gray-500">Use a detail the client shared. No links or sales pitch.</p>
    <button className={button} disabled={busy || disabled || !text.trim()} onClick={add}>{busy ? 'Adding…' : 'Add to outreach queue'}</button>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </article>
}

function ClientPlanner({ clientId }: { clientId: string }) {
  const fetcher = useCallback(() => celebrationAPI.planner(clientId), [clientId])
  const request = useKeyedRequest<CelebrationPlanner>(clientId, fetcher)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const data = request.data
  if (request.error) return <p role="alert">Could not load this calendar. <button className="underline" onClick={request.retry}>Retry</button></p>
  if (!data) return <p role="status">Loading occasions…</p>
  const full = !data.remaining_celebrations || !data.remaining_touchpoints
  return <div className="space-y-5">
    <div className={panel}><h2 className="text-lg font-semibold">{data.name} · {data.year}</h2>
      <p>{data.remaining_celebrations} celebration slots left · {data.remaining_touchpoints} total touchpoint slots left</p>
      <p className="text-sm text-gray-500">Choose up to two occasions each year, within five total touchpoints across linked properties. Existing alerts take priority; fixed dates are never moved.</p>
      {full && <p role="status" className="text-sm text-amber-700">The annual limit is reached. You can review existing plans below.</p>}
    </div>
    <h2 className="font-semibold">Planned occasions and history</h2>
    {!data.plans.length && <p className="text-sm text-gray-500">No celebrations planned yet.</p>}
    {data.plans.map(plan => <article key={plan.plan_id} className={panel}>
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{plan.title}</h3><span className="text-sm capitalize">{plan.status}</span></div>
      <p className="text-sm">{plan.starts_on} · {plan.matched_interest}</p><p className="text-sm break-words">{plan.text}</p>
      <div className="flex flex-wrap items-center gap-4">
        {plan.item_id && <Link className="text-orange-600 underline" href={`/messages?month=${plan.starts_on.slice(0, 7)}&property=${encodeURIComponent(plan.property_id || '')}&item=${encodeURIComponent(plan.item_id)}`}>Review message</Link>}
        {['planned', 'expired', 'unavailable'].includes(plan.status) && <button className="min-h-11 underline disabled:opacity-50" disabled={busy} onClick={async () => {
          setBusy(true); setError('')
          try { await celebrationAPI.edit(plan, plan.text, true); request.refresh() }
          catch (error) { setError(error instanceof Error ? error.message : 'Could not skip this occasion.'); request.refresh() }
          finally { setBusy(false) }
        }}>Skip occasion</button>}
      </div>
    </article>)}
    {error && <p role="alert" className="text-red-600">{error}</p>}
    <h2 className="font-semibold">Matching occasions</h2>
    {!data.candidates.length && <p className="text-sm text-gray-500">No upcoming shortlist occasions match this client&apos;s selected interests. Add interests the client has shared in property onboarding. Custom interests need review first.</p>}
    <div className="grid md:grid-cols-2 gap-4">{data.candidates.map(candidate => <Candidate key={`${clientId}:${candidate.observance_id}:${candidate.property_id}:${candidate.node_id}`} candidate={candidate} clientId={clientId} disabled={full || request.isLoading} onChanged={request.refresh} />)}</div>
  </div>
}

export default function CelebrationsPage() {
  const overview = useKeyedRequest('celebrations', celebrationAPI.overview)
  const [clientId, setClientId] = useState('')
  const [target, setTarget] = useState('')
  const [name, setName] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function link() {
    setBusy(true); setError('')
    try {
      const saved = await celebrationAPI.link(name || overview.data?.clients.find(c => c.client_id === target)?.name || '', selected, target || undefined)
      setClientId(saved.client_id); setSelected([]); setName(''); overview.refresh()
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not link these properties.') }
    finally { setBusy(false) }
  }
  return <main className="h-full overflow-y-auto bg-[#F8F9FB] dark:bg-[#0f0f0f] p-4 sm:p-7 text-[#0C1D38] dark:text-gray-100">
    <div className="max-w-5xl mx-auto space-y-6">
      <Link className="text-sm underline" href="/messages">Back to messages</Link>
      <header><h1 className="text-2xl font-semibold">Celebration calendar</h1><p className="mt-2 text-gray-500">A reason to say hello. Plan one or two personal messages for each client.</p><p className="mt-1 text-sm text-gray-500">2027 reviewed shortlist · Messages are reviewed and copied by you, never automatically sent.</p></header>
      {overview.error ? <p role="alert">Could not load clients. <button className="underline" onClick={overview.retry}>Retry</button></p> : !overview.data ? <p role="status">Loading clients…</p> : <>
        <section className={panel}>
          <label className="block font-medium">Client<select className={`${input} mt-2`} value={clientId} onChange={e => setClientId(e.target.value)}><option value="">Choose a client</option>{overview.data.clients.map(c => <option key={c.client_id} value={c.client_id}>{c.name}</option>)}</select></label>
          <details><summary className="cursor-pointer font-medium">Link properties for the same client</summary>
            <div className="space-y-4 mt-4">
              <p className="text-sm text-gray-500">Select only homes belonging to this same client. Linked homes share celebration limits and history. Names are never matched automatically.</p>
              <label className="block text-sm">Add to client<select className={`${input} mt-2`} value={target} onChange={e => setTarget(e.target.value)}><option value="">New client</option>{overview.data.clients.map(c => <option key={c.client_id} value={c.client_id}>{c.name}</option>)}</select></label>
              {!target && <label className="block text-sm">Client name<input className={`${input} mt-2`} maxLength={200} value={name} onChange={e => setName(e.target.value)} /></label>}
              <fieldset className="space-y-2"><legend className="text-sm mb-2">Unlinked properties</legend>{overview.data.properties.filter(p => !p.client_id).map(p => <label key={p.property_id} className="flex items-start gap-3 text-sm p-2"><input type="checkbox" checked={selected.includes(p.property_id)} onChange={e => setSelected(v => e.target.checked ? [...v, p.property_id] : v.filter(id => id !== p.property_id))} /><span>{p.name} · {p.address}</span></label>)}
                {!overview.data.properties.some(p => !p.client_id) && <p className="text-sm text-gray-500">All active properties are linked, or no properties are ready yet.</p>}
              </fieldset>
              <button className={button} disabled={busy || !selected.length || (!target && !name.trim())} onClick={link}>Link selected properties</button>
              {error && <p role="alert" className="text-red-600">{error}</p>}
            </div>
          </details>
        </section>
        {clientId && <ClientPlanner key={`${clientId}:${overview.data.properties.length}:${overview.data.properties.filter(p => p.client_id === clientId).length}`} clientId={clientId} />}
      </>}
    </div>
  </main>
}
