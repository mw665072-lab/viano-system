'use client'
import Link from 'next/link'
import BrokerPlans from './broker-plans'
import { useCallback, useEffect, useRef, useState } from 'react'
import { brokerAPI, type Membership, type Agent, type Preview, type Action, type Removal } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'

const panel = 'rounded-2xl border border-gray-200 dark:border-white/15 bg-white dark:bg-[#1a1a1a] p-5 space-y-4'
const input = 'w-full rounded-lg border border-gray-300 dark:border-white/20 bg-transparent p-3'
const button = 'min-h-11 rounded-lg bg-orange-600 px-4 py-2 text-white disabled:opacity-50'
const secondary = 'min-h-11 rounded-lg border px-4 py-2 disabled:opacity-50'
const readable = (code: string) => (({ broker_hold: 'pending change', delivery_cleanup_pending: 'Scheduled messages awaiting cancellation', processing_in_progress: 'Property processing still in progress', onboarding_in_progress: 'Inspection processing still in progress', provider_outcome_pending: 'A property check needs review', verification_in_progress: 'A property check is finishing', untracked_delivery_requires_reconciliation: 'An earlier message needs review by support' } as Record<string, string>)[code] || code.replaceAll('_', ' '))
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Could not complete this action. Please retry.'

function LoadError({ retry }: { retry: () => void }) {
  return <p role="alert">Could not load brokerage data. <button className="underline min-h-11" onClick={retry}>Retry</button></p>
}

function Pager({ offset, next, change }: { offset: number; next: boolean; change: (n: number) => void }) {
  return <div className="flex gap-3"><button className={secondary} disabled={!offset} onClick={() => change(Math.max(0, offset - 50))}>Previous page</button><button className={secondary} disabled={!next} onClick={() => change(offset + 50)}>Next page</button></div>
}

function AgentRow({ agent, bid, changed }: { agent: Agent; bid: string; changed: () => void }) {
  const [limit, setLimit] = useState(String(agent.property_limit))
  const [removal, setRemoval] = useState<Removal | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<unknown>) {
    setBusy(true); setError('')
    try { await action(); changed() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <article className={panel}>
    <div><h3 className="font-semibold">{agent.name}</h3><p className="text-sm break-all">{agent.email}</p><p className="text-sm text-gray-500">{agent.role} · {agent.active ? 'Active' : 'Removed'}</p></div>
    <p>{agent.active_properties} active · {agent.stored_properties} stored · {agent.pending_properties} pending</p>
    {agent.active && agent.agent_seat && <div className="flex flex-wrap items-end gap-3"><label>Property allocation<input aria-label={`Property allocation for ${agent.name}`} className={input} type="number" min={0} max={100000} value={limit} onChange={e => setLimit(e.target.value)} /></label><button className={button} disabled={busy || limit === '' || !Number.isInteger(Number(limit)) || Number(limit) < 0} onClick={() => run(() => brokerAPI.allocation(bid, agent, Number(limit)))}>Save allocation</button></div>}
    {agent.active && <button className={secondary} disabled={busy} onClick={() => run(async () => setRemoval(await brokerAPI.removalPreview(bid, agent.user_id)))}>Review removal</button>}
    {removal && <section className="border-t pt-4 space-y-3" aria-label={`Remove ${agent.name}`}>
      <h4 className="font-semibold">Remove {agent.name} from the brokerage?</h4>
      <p className="text-sm">This revokes brokerage access. Stored records move to your read-only custody. Their personal account and subscription remain unchanged.</p>
      {!removal.can_remove && <p role="status">Resolve the {removal.total_properties} assigned properties and pending transfers before removal.</p>}
      <ul className="list-disc pl-5">{removal.properties.map(p => <li key={p.property_id}>{p.name} — {readable(p.status)}</li>)}</ul>
      <div className="flex gap-3"><button className={button} disabled={busy || !removal.can_remove} onClick={() => run(() => brokerAPI.remove(bid, removal))}>Confirm removal</button><button className={secondary} onClick={() => setRemoval(null)}>Cancel</button></div>
    </section>}
    {error && <p role="alert" className="text-red-600">{error}</p>}
  </article>
}

function Agents({ bid }: { bid: string }) {
  const inviteEmail = useRef<HTMLInputElement>(null)
  useEffect(() => { if (window.location.hash === '#invite') inviteEmail.current?.focus() }, [])
  const [offset, setOffset] = useState(0)
  const fetcher = useCallback(() => brokerAPI.agents(bid, offset), [bid, offset])
  const data = useKeyedRequest(`${bid}:${offset}`, fetcher)
  const [email, setEmail] = useState('')
  const [allocation, setAllocation] = useState('0')
  const [inviteLink, setInviteLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function invite(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setInviteLink('')
    try { const result = await brokerAPI.invite(bid, email, Number(allocation)); setInviteLink(`${window.location.origin}/broker/invitation#token=${encodeURIComponent(result.token)}`); setEmail(''); data.refresh() }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return <div className="space-y-5"><h2 className="text-xl font-semibold">Agents and invitations</h2>
    <form className={panel} onSubmit={invite}><h3 className="font-semibold">Invite an agent</h3><p className="text-sm">An invitation reserves one seat for seven days. Share the generated link with the agent; no email is sent automatically.</p>
      <label className="block">Agent email<input ref={inviteEmail} id="invite" className={input} type="email" required maxLength={320} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="block">Initial property allocation<input className={input} type="number" min={0} max={100000} required value={allocation} onChange={e => setAllocation(e.target.value)} /></label>
      <button className={button} disabled={busy}>Create invitation</button>
      {inviteLink && <label className="block">Invitation link — copy and share<input aria-label="Invitation link" className={input} readOnly value={inviteLink} onFocus={e => e.target.select()} /></label>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </form>
    {data.error ? <LoadError retry={data.retry} /> : !data.data ? <p role="status">Loading agents…</p> : <>
      <div className="grid lg:grid-cols-2 gap-4">{data.data.items.map(agent => <AgentRow key={`${agent.user_id}:${agent.revision}`} agent={agent} bid={bid} changed={data.refresh} />)}</div>
      <h3 className="font-semibold">Pending invitations</h3>{!data.data.invitations.length && <p>No pending invitations on this page.</p>}
      {data.data.invitations.map(i => <article className={panel} key={i.invitation_id}><p className="break-all">{i.email} · {i.property_limit} properties</p><p className="text-sm">Expires {new Date(i.expires_at).toLocaleDateString()}</p><button className={secondary} disabled={busy} onClick={async () => {
        setBusy(true); setError(''); try { await brokerAPI.revoke(bid, i.invitation_id); data.refresh() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
      }}>Revoke invitation</button></article>)}
      <Pager offset={offset} next={data.data.items.length === 50 || data.data.invitations.length === 50} change={setOffset} />
    </>}
  </div>
}

function Enrollment({ bid, changed }: { bid: string; changed: () => void }) {
  const fetcher = useCallback(() => brokerAPI.candidates(bid), [bid])
  const request = useKeyedRequest(bid, fetcher)
  const [ids, setIds] = useState<string[]>([])
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return <details className={panel}><summary className="cursor-pointer font-semibold">Enroll your personal properties</summary>
    <p>Only properties you explicitly select become visible to the brokerage. The brokerage retains enrolled records after you leave; your unenrolled properties remain personal.</p>
    {request.error ? <LoadError retry={request.retry} /> : !request.data ? <p role="status">Loading properties…</p> : <fieldset className="space-y-3"><legend>Select properties to enroll</legend>{request.data.items.map(p => <label className="flex gap-3" key={p.property_id}><input type="checkbox" checked={ids.includes(p.property_id)} onChange={e => setIds(old => e.target.checked ? [...old, p.property_id] : old.filter(id => id !== p.property_id))} /><span>{p.name} · {p.address}</span></label>)}{!request.data.items.length && <p>No eligible personal properties.</p>}</fieldset>}
    <label className="flex gap-3"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /><span>I agree to enroll the selected properties and give this brokerage continuing access to their records.</span></label>
    <button className={button} disabled={busy || !consent || !ids.length} onClick={async () => { setBusy(true); setError(''); try { await brokerAPI.enroll(bid, ids, consent); setIds([]); setConsent(false); request.refresh(); changed() } catch (e) { setError(errorText(e)) } finally { setBusy(false) } }}>Enroll selected properties</button>
    {error && <p role="alert" className="text-red-600">{error}</p>}
  </details>
}

function Portfolio({ membership }: { membership: Membership }) {
  const bid = membership.brokerage_id
  const [state, setState] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [agentFilter, setAgentFilter] = useState('')
  const fetcher = useCallback(() => brokerAPI.properties(bid, state, search, agentFilter, offset), [bid, state, search, agentFilter, offset])
  const request = useKeyedRequest(`${bid}:${state}:${search}:${agentFilter}:${offset}`, fetcher)
  const agentsFetcher = useCallback(() => membership.can_manage ? brokerAPI.agents(bid) : Promise.resolve({ items: [], invitations: [] }), [bid, membership.can_manage])
  const agents = useKeyedRequest(bid, agentsFetcher)
  const [selected, setSelected] = useState<string[]>([])
  const [action, setAction] = useState<Action>('reassign')
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const key = useRef('')
  const invalidate = () => { setPreview(null); setSelected([]); setOffset(0) }
  async function review() {
    setBusy(true); setError(''); setNotice(''); setPreview(null)
    try { setPreview(await brokerAPI.preview(bid, action, selected, action === 'store' ? null : target)); key.current = crypto.randomUUID() }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function confirm() {
    if (!preview) return
    setBusy(true); setError('')
    try { const result = await brokerAPI.operate(bid, preview, reason, key.current); setNotice(result.state === 'completed' ? 'Property update completed.' : 'Property activity is paused while existing work settles. Review Operations for progress.'); setPreview(null); setSelected([]); request.refresh() }
    catch (e) { setError(errorText(e)); request.refresh() } finally { setBusy(false) }
  }
  return <section className="space-y-5"><h2 className="text-xl font-semibold">Brokerage properties</h2>
    {membership.agent_seat && <Enrollment bid={bid} changed={request.refresh} />}
    <div className="grid sm:grid-cols-3 gap-3"><label>Lifecycle<select className={input} value={state} onChange={e => { setState(e.target.value); invalidate() }}><option value="">All properties</option><option value="active">Active</option><option value="stored">Stored</option><option value="broker_hold">Pending operation</option></select></label>
      <label>Search<input className={input} value={search} onChange={e => { setSearch(e.target.value); invalidate() }} placeholder="Property name or address" /></label>
      {membership.can_manage && <label>Assigned agent<select className={input} value={agentFilter} onChange={e => { setAgentFilter(e.target.value); invalidate() }}><option value="">All agents</option>{agents.data?.items.map(a => <option key={a.user_id} value={a.user_id}>{a.name}</option>)}</select></label>}
    </div>
    {request.error ? <LoadError retry={request.retry} /> : !request.data ? <p role="status">Loading portfolio…</p> : <>
      {!request.data.items.length && <p>No properties match these filters.</p>}
      <div className="grid lg:grid-cols-2 gap-4">{request.data.items.map(p => <article className={panel} key={p.property_id}><div className="flex gap-3">{membership.can_manage && <input aria-label={`Select ${p.name}`} type="checkbox" disabled={busy || p.status === 'broker_hold'} checked={selected.includes(p.property_id)} onChange={e => { setPreview(null); setSelected(old => e.target.checked ? [...old, p.property_id] : old.filter(id => id !== p.property_id)) }} />}<div><Link className="font-semibold text-orange-600 underline" href={`/broker/properties/${encodeURIComponent(p.property_id)}`}>{p.name}</Link><p>{p.address}</p><p className="text-sm capitalize">{readable(p.status)} · {agents.data?.items.find(a => a.user_id === p.user_id)?.name || p.user_id}</p></div></div></article>)}</div>
      <Pager offset={offset} next={offset + 50 < request.data.total} change={n => { setOffset(n); setSelected([]); setPreview(null) }} />
    </>}
    {membership.can_manage && <section className={panel} aria-label="Property administration"><h3 className="font-semibold">Update selected properties</h3><p className="text-sm">Select all homes linked to the same celebration client when reassigning. History stays with each property.</p>
      <label className="block">Action<select className={input} disabled={busy} value={action} onChange={e => { setAction(e.target.value as Action); setPreview(null) }}><option value="reassign">Reassign</option><option value="store">Move to Stored</option><option value="activate">Activate stored properties</option></select></label>
      {action !== 'store' && <label className="block">Target agent<select className={input} disabled={busy} value={target} onChange={e => { setTarget(e.target.value); setPreview(null) }}><option value="">Choose an active agent</option>{agents.data?.items.filter(a => a.active && a.agent_seat).map(a => <option key={a.user_id} value={a.user_id}>{a.name}</option>)}</select></label>}
      <label className="block">Reason<textarea className={input} value={reason} maxLength={500} onChange={e => setReason(e.target.value)} /></label>
      <button className={secondary} disabled={busy || !selected.length || (action !== 'store' && !target)} onClick={review}>Preview changes</button>
      {preview && <section className="border-t pt-4 space-y-3" aria-label="Confirm property changes"><h4 className="font-semibold">Review {readable(preview.action)}</h4><ul className="list-disc pl-5">{preview.properties.map(p => <li key={p.property_id}>{p.name} · currently {readable(p.status)}</li>)}</ul><p>Documents, reviewed facts and contact history are preserved. Pending activity will pause during the change.</p>{preview.blockers.map(b => <p key={b.code} role="status">{readable(b.code)}: {b.count}</p>)}<div className="flex gap-3"><button className={button} disabled={busy || !reason.trim()} onClick={confirm}>Confirm property changes</button><button className={secondary} disabled={busy} onClick={() => setPreview(null)}>Cancel</button></div></section>}
    </section>}
    {error && <p role="alert" className="text-red-600">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>
}

function Operations({ bid }: { bid: string }) {
  const [offset, setOffset] = useState(0)
  const fetcher = useCallback(() => brokerAPI.operations(bid, offset), [bid, offset])
  const request = useKeyedRequest(`${bid}:${offset}`, fetcher)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (!request.data?.items.some(o => o.state === 'pending')) return; const timer = setInterval(request.refresh, 15000); return () => clearInterval(timer) }, [request.data, request.refresh])
  return <section className="space-y-4"><h2 className="text-xl font-semibold">Operations</h2><p>Property activity stays paused while existing work finishes and scheduled messages are cancelled. Contact support if a change remains pending.</p>
    {request.error ? <LoadError retry={request.retry} /> : !request.data ? <p role="status">Loading operations…</p> : <>{!request.data.items.length && <p>No operations yet.</p>}{request.data.items.map(op => <article className={panel} key={op.operation_id}><h3 className="capitalize font-semibold">{readable(op.action)} · {op.state}</h3><p>{op.property_ids.length} {op.property_ids.length === 1 ? 'property' : 'properties'}</p>{op.blockers.map(b => <p key={b.code}>{readable(b.code)}: {b.count}</p>)}{op.state === 'pending' && <button className={secondary} disabled={busy} onClick={async () => { setBusy(true); setError(''); try { await brokerAPI.retry(bid, op.operation_id); request.refresh() } catch (e) { setError(errorText(e)) } finally { setBusy(false) } }}>Recheck operation</button>}</article>)}<Pager offset={offset} next={request.data.items.length === 50} change={setOffset} /></>}{error && <p role="alert">{error}</p>}
  </section>
}

function Overview({ bid, settings = false }: { bid: string; settings?: boolean }) {
  const fetcher = useCallback(() => brokerAPI.overview(bid), [bid])
  const request = useKeyedRequest(bid, fetcher)
  if (request.error) return <LoadError retry={request.retry} />
  if (!request.data) return <p role="status">Loading brokerage…</p>
  const d = request.data
  return <section className="space-y-5"><h2 className="text-xl font-semibold">{settings ? 'Limits and billing' : 'Portfolio overview'}</h2><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{[['Reserved seats', `${d.seats_reserved} / ${d.seat_limit}`], ['Active properties', `${d.active_properties} / ${d.property_limit}`], ['Stored properties', d.stored_properties], ['Pending changes', d.pending_properties]].map(([label, value]) => <article className={panel} key={label}><h3 className="text-sm text-gray-500">{label}</h3><p className="text-3xl font-semibold">{value}</p></article>)}</div><div className={panel}><p>{d.allocated_properties} of {d.property_limit} properties allocated to agents and invitations.</p><p>Contracted limits are managed by Viano. You can change agent allocations within these limits from Agents.</p><p>{d.billing_policy === 'brokerage_funded' ? 'Your company plan funds active agent seats and paid features within their assigned allocations. Existing individual subscriptions are not automatically cancelled.' : 'This operator-provisioned company uses individual agent subscriptions. Choose a brokerage plan to test company-funded access.'}</p><Link href="/broker/plans" className="underline text-orange-600">View brokerage plans</Link></div></section>
}

function History({ bid }: { bid: string }) {
  const [offset, setOffset] = useState(0)
  const fetcher = useCallback(() => brokerAPI.audit(bid, offset), [bid, offset])
  const request = useKeyedRequest(`${bid}:${offset}`, fetcher)
  return <section className="space-y-4"><h2 className="text-xl font-semibold">Administrative history</h2>{request.error ? <LoadError retry={request.retry} /> : !request.data ? <p role="status">Loading history…</p> : <>{request.data.items.map(item => <article className={panel} key={item.event_id}><h3 className="capitalize font-semibold">{readable(item.action)}</h3><p className="text-sm break-all">{item.actor_id} · {item.subject_id}</p><p className="text-sm">{item.created_at && new Date(item.created_at).toLocaleString()}</p></article>)}<Pager offset={offset} next={request.data.items.length === 50} change={setOffset} /></>}</section>
}

function Detail({ bid, propertyId }: { bid: string; propertyId: string }) {
  const fetcher = useCallback(() => brokerAPI.detail(bid, propertyId), [bid, propertyId])
  const request = useKeyedRequest(`${bid}:${propertyId}`, fetcher)
  const [documentError, setDocumentError] = useState('')
  const [documentUrl, setDocumentUrl] = useState('')
  if (request.error) return <LoadError retry={request.retry} />
  if (!request.data) return <p role="status">Loading property record…</p>
  const d = request.data
  return <section className="space-y-5"><Link className="text-orange-600 underline lg:hidden" href="/broker/properties">Back to portfolio</Link><div><h2 className="text-2xl font-semibold">{d.name}</h2><p>{d.address}</p><p className="capitalize">{readable(d.status)} · Read-only record</p></div>
    <div className="grid lg:grid-cols-2 gap-4"><article className={panel}><h3 className="font-semibold">Systems</h3>{d.systems.map(s => <p key={s.system_id}>{s.system_type} · {s.age_at_inspection == null ? 'Age not recorded' : `${s.age_at_inspection} years at inspection`}</p>)}{!d.systems.length && <p>No systems recorded.</p>}</article>
      <article className={panel}><h3 className="font-semibold">Inspection documents</h3>{d.documents.map(doc => <p key={doc.document_id}><button className="underline text-orange-600 min-h-11" onClick={async () => { setDocumentError(''); setDocumentUrl(''); try { setDocumentUrl((await brokerAPI.documentLink(bid, propertyId, doc.document_id)).url) } catch (e) { setDocumentError(errorText(e)) } }}>{doc.name}</button> · {doc.type}</p>)}{!d.documents.length && <p>No documents recorded.</p>}{documentUrl && <a className="underline text-orange-600" href={documentUrl} target="_blank" rel="noreferrer">Open document (link valid for one minute)</a>}{documentError && <p role="alert">{documentError}</p>}</article>
      <article className={panel}><h3 className="font-semibold">Improvements</h3>{d.improvements.map((w, i) => <p key={i}>{w.category} · {w.work_type} {w.installed_year || ''}</p>)}{!d.improvements.length && <p>No improvements recorded.</p>}</article>
      <article className={panel}><h3 className="font-semibold">Client interests</h3>{d.interests.map((i, n) => <p key={n}>{i.label || i.node_id || 'Custom interest'}</p>)}{!d.interests.length && <p>No interests recorded.</p>}</article></div>
    <article className={panel}><h3 className="font-semibold">Contact history</h3>{d.contacts.map((c, i) => <p key={i}>{c.date} · {c.title || 'Client contact'} · {c.actor_id}</p>)}{d.celebrations.map((c, i) => <p key={`celebration-${i}`}>{c.date} · {c.text}</p>)}{!d.contacts.length && !d.celebrations.length && <p>No contact history recorded.</p>}</article>
    <article className={panel}><h3 className="font-semibold">Assignment history</h3>{d.history.map((h, i) => <p key={i}>{h.date && new Date(h.date).toLocaleString()} · {readable(h.action)} · {h.actor_id}</p>)}</article>
  </section>
}

export default function BrokerDashboard({ section = 'overview', propertyId }: { section?: string; propertyId?: string }) {
  const request = useKeyedRequest('broker-context', brokerAPI.me)
  const refreshContext = request.refresh
  useEffect(() => { window.addEventListener('focus', refreshContext); return () => window.removeEventListener('focus', refreshContext) }, [refreshContext])
  const membership = request.data?.membership
  return <main className="mx-auto max-w-7xl p-4 sm:p-6 space-y-6"><header><h1 className="text-3xl font-semibold">Brokerage</h1><p className="text-gray-500">{membership?.name || 'Manage your team and property portfolio'}</p></header>
    {request.error ? <p role="alert">Brokerage access is unavailable. Sign in with an invited account or contact your broker. <button className="underline min-h-11" onClick={request.retry}>Retry</button></p> : !request.data ? <p role="status">Checking brokerage access…</p> : !membership ? <p>You do not have an active brokerage membership. Use your invitation link to join, or <Link className="underline" href="/broker/register">register your company</Link>.</p> : <>
      <nav className="flex flex-wrap gap-2" aria-label="Brokerage navigation">{(membership.can_manage ? [['overview', '/broker', 'Overview'], ['agents', '/broker/agents', 'Agents'], ['properties', '/broker/properties', 'Properties'], ['operations', '/broker/operations', 'Operations'], ['history', '/broker/history', 'History'], ['plans', '/broker/plans', 'Plans'], ['settings', '/broker/settings', 'Settings']] : [['properties', '/broker/properties', 'My brokerage properties']]).map(([id, href, label]) => <Link key={id} href={href} aria-current={section === id ? 'page' : undefined} className={`${secondary} ${section === id ? 'border-orange-500 text-orange-600' : ''}`}>{label}</Link>)}</nav>
      {propertyId ? <Detail bid={membership.brokerage_id} propertyId={propertyId} /> : !membership.can_manage || section === 'properties' ? <Portfolio membership={membership} /> : section === 'plans' ? <BrokerPlans bid={membership.brokerage_id} /> : section === 'agents' ? <Agents bid={membership.brokerage_id} /> : section === 'operations' ? <Operations bid={membership.brokerage_id} /> : section === 'history' ? <History bid={membership.brokerage_id} /> : <Overview bid={membership.brokerage_id} settings={section === 'settings'} />}
    </>}
  </main>
}
