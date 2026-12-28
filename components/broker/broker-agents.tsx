'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { brokerAPI, type Agent, type Invitation } from '@/lib/brokerages'
import { copyText } from '@/lib/outreach-dates'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageError } from './broker-copy'
import { PAGE_SIZE, PortfolioPager, SearchBox, pageOffset, setFilter, usePortfolioAgents } from './broker-portfolio-ui'
import { RemoveAgentButton } from './broker-remove-agent'
import { useBrokerWorkspace } from './broker-shell'
import { BrokerDialog, Person } from './broker-ui'
import s from './broker-overview.module.css'
import { BrokerAgentsSkeleton } from '@/components/skeletons/broker'

const MAX_ALLOCATION = 100_000

function Allocation({ agent, bid, refresh }: { agent: Agent; bid: string; refresh: () => void }) {
  const [limit, setLimit] = useState(String(agent.property_limit))
  const [saved, setSaved] = useState({ propertyLimit: agent.property_limit, revision: agent.revision })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = limit !== '' && Number.isInteger(Number(limit)) && Number(limit) >= 0 && Number(limit) <= MAX_ALLOCATION
  const changed = Number(limit) !== saved.propertyLimit
  const errorId = `allocation-error-${agent.user_id}`

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy || !valid || !changed) return
    setBusy(true)
    setError('')
    try {
      const propertyLimit = Number(limit)
      const { revision } = await brokerAPI.allocation(bid, { user_id: agent.user_id, revision: saved.revision }, propertyLimit)
      setSaved({ propertyLimit, revision })
      refresh()
    }
    catch (failure) { setError(brokerageError(failure, 'Could not save the allocation. Try again.')) }
    finally { setBusy(false) }
  }

  return <form onSubmit={save} className={s.inlineForm}>
    <input aria-label={`Allocation for ${agent.name}`} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
      className={s.input} type="number" min={0} max={MAX_ALLOCATION} required value={limit} disabled={busy}
      onChange={event => { setLimit(event.target.value); setError('') }} />
    {changed && <button className={s.button} disabled={busy || !valid}>Save</button>}
    {error && <p id={errorId} role="alert" className={s.inlineError}>{error}</p>}
  </form>
}

function AgentRow({ agent, bid, lastBroker, refresh }: { agent: Agent; bid: string; lastBroker: boolean; refresh: () => void }) {
  const url = `/broker/agents/${encodeURIComponent(agent.user_id)}`
  const works = agent.active && agent.agent_seat
  return <tr>
    <td data-label="Agent"><Person name={agent.name} detail={agent.email} />
      {agent.role === 'broker' && <p><span className={`${s.chip} ${s.stored}`}>{lastBroker ? 'Last broker' : 'Broker'}</span></p>}</td>
    <td data-label="Clients">{agent.clients}</td>
    <td data-label="Active">{agent.active_properties}{agent.pending_properties > 0 && <p className={s.muted}>{agent.pending_properties} pending</p>}</td>
    <td data-label="Allocation">{works ? <Allocation agent={agent} bid={bid} refresh={refresh} /> : '—'}</td>
    <td data-label="Stored">{agent.stored_properties}</td>
    <td data-label="Due / overdue">{agent.due_count} / {agent.overdue_count}</td>
    <td>{!agent.active ? <span className={`${s.chip} ${s.stored}`}>Removed</span> : <div className={s.rowActions}>
      {works && <><Link className={s.button} href={url} aria-label={`View ${agent.name}'s desk`}>View desk</Link>
        <Link className={`${s.button} ${s.soft}`} href={`${url}/reassign`} aria-label={`Remove and reassign ${agent.name}`}>Remove &amp; reassign</Link></>}
      {!works && !lastBroker && <RemoveAgentButton bid={bid} agent={agent} onRemoved={refresh}>Remove</RemoveAgentButton>}
    </div>}</td>
  </tr>
}

function InviteDialog({ bid, seats, properties, onClose, onCreated }: { bid: string; seats?: number; properties?: number; onClose: () => void; onCreated: () => void }) {
  const [email, setEmail] = useState('')
  const [allocation, setAllocation] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invite, setInvite] = useState<{ email: string; url: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  // Opening a modal focuses its Close button; start in the form instead.
  useEffect(() => { field.current?.focus() }, [])

  async function create(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const address = email.trim()
      const result = await brokerAPI.invite(bid, address, Number(allocation))
      setInvite({ email: address, url: `${window.location.origin}/broker/invitation?token=${encodeURIComponent(result.token)}` })
      onCreated()
    } catch (failure) { setError(brokerageError(failure, 'Could not create the invitation. Try again.')) }
    finally { setBusy(false) }
  }

  if (invite) return <BrokerDialog key="created" title="Invite created" onClose={onClose}>
    <p>Share this link with <strong>{invite.email}</strong>. It&apos;s shown only once and works for 7 days. We don&apos;t email it, so send it yourself.</p>
    <label className={s.dialogField}>Invitation link<input className={s.input} value={invite.url} readOnly onFocus={event => event.target.select()} /></label>
    {error && <p className={s.inlineError} role="alert">{error}</p>}
    <div className={s.dialogActions}><button className={s.button} onClick={async () => {
      try { await copyText(invite.url); setCopied(true); setError('') }
      catch { setError('Could not copy the link. Select it and copy it manually.') }
    }}>{copied ? 'Copied' : 'Copy link'}</button><button className={`${s.button} ${s.primary}`} onClick={onClose}>Done</button></div>
  </BrokerDialog>

  return <BrokerDialog key="form" title="Invite an agent" onClose={() => { if (!busy) onClose() }}>
    {seats != null && properties != null && <p className={s.muted}>{seats} {seats === 1 ? 'seat' : 'seats'} and {properties.toLocaleString()} {properties === 1 ? 'property' : 'properties'} left to assign.</p>}
    <form onSubmit={create}>
      <label className={s.dialogField}>Email<input className={s.input} type="email" required maxLength={320} value={email} ref={field}
        aria-describedby="invite-email-help" onChange={event => setEmail(event.target.value)} disabled={busy} placeholder="agent@example.com" /></label>
      <p id="invite-email-help" className={s.muted}>They must sign in with this address to accept.</p>
      <label className={s.dialogField}>Property allocation<input className={s.input} type="number" required min={0} max={MAX_ALLOCATION} value={allocation}
        aria-describedby="invite-allocation-help" onChange={event => setAllocation(event.target.value)} disabled={busy} /></label>
      <p id="invite-allocation-help" className={s.muted}>How many active properties this agent can hold.</p>
      <p className={`${s.note} mt-4`}>Viano creates a private link for you to share. It works once and expires after 7 days.</p>
      {error && <p className={s.inlineError} role="alert">{error}</p>}
      <div className={s.dialogActions}><button type="button" className={s.button} disabled={busy} onClick={onClose}>Cancel</button>
        <button className={`${s.button} ${s.primary}`} disabled={busy}>{busy ? 'Creating…' : 'Create invite'}</button></div>
    </form>
  </BrokerDialog>
}

export default function BrokerAgents() {
  const { membership, billing, canInvite, overviewRequest } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const params = useSearchParams()
  const search = (params.get('q') ?? '').slice(0, 200)
  const offset = pageOffset(params.get('page'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revoke, setRevoke] = useState<Invitation | null>(null)
  const request = useKeyedRequest(JSON.stringify([bid, search, offset]), () => brokerAPI.agents(bid, offset, search))
  // "Last broker" needs the whole team, not the page or search on screen.
  const team = usePortfolioAgents(bid)
  const brokers = team.data?.filter(agent => agent.active && agent.role === 'broker').length
  const company = overviewRequest.data
  const inviting = canInvite && params.get('invite') === '1'

  function refresh() {
    request.refresh()
    void team.refresh()
    overviewRequest.refresh()
  }

  async function revokeInvite() {
    if (!revoke || busy) return
    setBusy(true)
    setError('')
    try { await brokerAPI.revoke(bid, revoke.invitation_id); setRevoke(null); refresh() }
    catch (failure) { setError(brokerageError(failure, 'Could not revoke the invitation. Try again.')) }
    finally { setBusy(false) }
  }

  const data = request.data
  return <>
    <div className={s.searchRow}><SearchBox label="Search agents by name or email" />
      {company && <span>{company.seats_reserved} of {company.seat_limit} seats used, {company.allocated_properties.toLocaleString()} of {company.property_limit.toLocaleString()} properties allocated</span>}</div>
    {billing && !billing.subscription?.active && <p className={s.muted}><Link className="underline" href="/broker/plans">Choose a plan</Link> to invite agents.</p>}
    {request.error ? <div className={s.error} role="alert">Could not load agents. <button className={s.button} onClick={request.retry}>Try again</button></div> : !data ? <BrokerAgentsSkeleton /> : <>
      <section className={`${s.card} ${s.section}`}><h2>All agents</h2>
        <p className={s.muted}>{data.total != null ? `${data.total} ${data.total === 1 ? 'person' : 'people'}${search ? ` matching “${search}”` : ' on your team'}` : 'Your team'}. Due and overdue are this month&apos;s touchpoints.</p>
        {data.items.length ? <table className={`${s.table} ${s.agentsTable}`}>
          <thead><tr>{['Agent', 'Clients', 'Active', 'Allocation', 'Stored', 'Due / overdue'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.items.map(agent => <AgentRow key={`${agent.user_id}:${agent.revision}`} agent={agent} bid={bid} refresh={refresh}
            lastBroker={agent.role === 'broker' && agent.active && (brokers ?? 1) <= 1} />)}</tbody>
        </table> : <p className={`${s.muted} mt-4`}>{search ? 'No agents match this search.' : 'No team members on this page.'}</p>}
        <PortfolioPager offset={offset} hasNext={data.items.length === PAGE_SIZE || data.invitations.length === PAGE_SIZE}
          onChange={value => setFilter({ page: value ? String(value / PAGE_SIZE + 1) : '' })} />
      </section>
      {!search && <section className={`${s.card} ${s.section}`}><h2>Pending invitations</h2><p className={s.muted}>Each one holds a seat until it is accepted, revoked or expires.</p>
        {data.invitations.length ? <table className={s.table}>
          <thead><tr>{['Email', 'Allocation', 'Expires'].map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{data.invitations.map(item => <tr key={item.invitation_id}>
            <td data-label="Email">{item.email}</td><td data-label="Allocation">{item.property_limit} properties</td><td data-label="Expires">{brokerageDate(item.expires_at)}</td>
            <td><button className={s.button} onClick={() => { setError(''); setRevoke(item) }}>Revoke</button></td>
          </tr>)}</tbody>
        </table> : <p className={`${s.muted} mt-4`}>No pending invitations.</p>}</section>}
    </>}
    {inviting && <InviteDialog bid={bid} seats={company ? Math.max(0, company.seat_limit - company.seats_reserved) : undefined}
      properties={company ? Math.max(0, company.property_limit - company.allocated_properties) : undefined}
      onClose={() => setFilter({ invite: '' }, true)} onCreated={refresh} />}
    {revoke && <BrokerDialog title="Revoke invitation?" onClose={() => { if (!busy) setRevoke(null) }}>
      <p>The link for <strong>{revoke.email}</strong> will stop working.</p>
      {error && <p className={s.inlineError} role="alert">{error}</p>}
      <div className={s.dialogActions}><button className={s.button} disabled={busy} onClick={() => setRevoke(null)}>Cancel</button>
        <button className={`${s.button} ${s.danger}`} disabled={busy} onClick={() => void revokeInvite()}>Revoke invitation</button></div>
    </BrokerDialog>}
  </>
}
