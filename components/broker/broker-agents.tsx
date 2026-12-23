'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { brokerAPI, type Agent, type Invitation, type Removal } from '@/lib/brokerages'
import { copyText } from '@/lib/outreach-dates'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageError } from './broker-copy'
import { useBrokerWorkspace } from './broker-shell'
import { BrokerDialog, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import { BrokerAgentsSkeleton } from '@/components/skeletons/broker'

const PAGE_SIZE = 50
const MAX_ALLOCATION = 100_000

function Row({ agent, bid, lastBroker, refresh }: { agent: Agent; bid: string; lastBroker: boolean; refresh: () => void }) {
  const [limit, setLimit] = useState(String(agent.property_limit))
  const [saved, setSaved] = useState({ propertyLimit: agent.property_limit, revision: agent.revision })
  const [busy, setBusy] = useState(false)
  const [allocationError, setAllocationError] = useState('')
  const [removalError, setRemovalError] = useState('')
  const [removal, setRemoval] = useState<Removal | null>(null)
  const valid = limit !== '' && Number.isInteger(Number(limit)) && Number(limit) >= 0 && Number(limit) <= MAX_ALLOCATION
  const changed = Number(limit) !== saved.propertyLimit
  const errorId = `allocation-error-${agent.user_id}`

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy || !valid || !changed) return
    setBusy(true)
    setAllocationError('')
    try {
      const propertyLimit = Number(limit)
      const { revision } = await brokerAPI.allocation(bid, { user_id: agent.user_id, revision: saved.revision }, propertyLimit)
      setSaved({ propertyLimit, revision })
      refresh()
    }
    catch (error) { setAllocationError(brokerageError(error, 'Could not save the allocation. Try again.')) }
    finally { setBusy(false) }
  }

  async function review() {
    setBusy(true)
    setRemovalError('')
    try { setRemoval(await brokerAPI.removalPreview(bid, agent.user_id)) }
    catch (error) { setRemovalError(brokerageError(error, 'Could not review removal. Try again.')) }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!removal?.can_remove || lastBroker || busy) return
    setBusy(true)
    setRemovalError('')
    try { await brokerAPI.remove(bid, removal); setRemoval(null); refresh() }
    catch (error) { setRemovalError(brokerageError(error, 'Could not remove this agent. Try again.')) }
    finally { setBusy(false) }
  }

  return <tr>
    <td data-label="Agent"><strong>{agent.name}</strong><p className={s.muted}>{agent.email}</p></td>
    <td data-label="Role">{agent.role === 'broker' ? 'Broker' : 'Agent'}{lastBroker && <p><span className={`${s.chip} ${s.stored}`}>Last broker</span></p>}</td>
    <td data-label="Allocation">{agent.active && agent.agent_seat ? <form onSubmit={save} className={s.inlineForm}>
      <input aria-label={`Allocation for ${agent.name}`} aria-invalid={!!allocationError} aria-describedby={allocationError ? errorId : undefined}
        className={s.input} type="number" min={0} max={MAX_ALLOCATION} required value={limit} disabled={busy}
        onChange={event => { setLimit(event.target.value); setAllocationError('') }} />
      {changed && <button className={s.button} disabled={busy || !valid}>Save</button>}
      {allocationError && <p id={errorId} role="alert" className={s.inlineError}>{allocationError}</p>}
    </form> : `${agent.property_limit} properties`}</td>
    <td data-label="Portfolio">{agent.active_properties} active · {agent.pending_properties} pending · {agent.stored_properties} stored</td>
    <td data-label="Actions">{agent.active ? <span title={lastBroker ? 'A company needs at least one broker.' : undefined}>
      <button type="button" className={s.button} disabled={lastBroker || busy} onClick={() => void review()}
        aria-describedby={lastBroker ? `last-broker-${agent.user_id}` : undefined}>Remove</button>
      {lastBroker && <span id={`last-broker-${agent.user_id}`} className="sr-only">A company needs at least one broker.</span>}
    </span> : 'Removed'}
    {!removal && removalError && <p className={s.inlineError} role="alert">{removalError}</p>}
    {removal && <BrokerDialog title={`Remove ${agent.name}?`} onClose={() => { if (!busy) setRemoval(null) }}>
      {removal.can_remove ? <p>This revokes brokerage access. Stored records move to the acting broker&apos;s read-only custody.</p> :
        <p>{removal.total_properties ? <>{agent.name} still has {removal.total_properties} {removal.total_properties === 1 ? 'property' : 'properties'}. Reassign or store {removal.total_properties === 1 ? 'it' : 'them'} before removing this agent.</> : 'Review pending property changes before removing this agent.'}</p>}
      {!!removal.properties.length && <ul className={s.dialogList}>{removal.properties.map(property => <li key={property.property_id}><span>{property.name}</span><StatusBadge status={property.status} /></li>)}</ul>}
      {removalError && <p className={s.inlineError} role="alert">{removalError}</p>}
      <div className={s.dialogActions}>
        {removal.can_remove ? <><button className={s.button} disabled={busy} onClick={() => setRemoval(null)}>Cancel</button>
          <button className={`${s.button} ${s.danger}`} disabled={busy} onClick={() => void remove()}>{busy ? 'Removing…' : 'Remove agent'}</button></> : <>
          <button className={s.button} disabled>Remove</button>
          <Link className={`${s.button} ${s.primary}`} href={`/broker/properties?agent=${encodeURIComponent(agent.user_id)}`}>Review properties</Link>
        </>}
      </div>
    </BrokerDialog>}
    </td>
  </tr>
}

export default function BrokerAgents() {
  const { membership, billing, canInvite: active } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const [offset, setOffset] = useState(0)
  const [email, setEmail] = useState('')
  const [allocation, setAllocation] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [invite, setInvite] = useState<{ email: string; url: string } | null>(null)
  const [revoke, setRevoke] = useState<Invitation | null>(null)
  const [copied, setCopied] = useState(false)
  const inviteField = useRef<HTMLInputElement>(null)
  const request = useKeyedRequest(`${bid}:${offset}`, () => brokerAPI.agents(bid, offset))
  const team = useKeyedRequest(request.data ? bid : null, async () => {
    let count = 0
    for (let page = 0; ; page += PAGE_SIZE) {
      const { items } = page === offset && request.data ? request.data : await brokerAPI.agents(bid, page)
      count += items.filter(agent => agent.active && agent.role === 'broker').length
      if (count > 1 || items.length < PAGE_SIZE) return count
    }
  })
  useEffect(() => {
    if (active && window.location.hash === '#invite') inviteField.current?.focus()
  }, [active])

  async function createInvite(event: FormEvent) {
    event.preventDefault()
    if (busy || !active) return
    setBusy(true)
    setError('')
    setCopied(false)
    setDialogError('')
    try {
      const address = email.trim()
      const result = await brokerAPI.invite(bid, address, Number(allocation))
      setInvite({ email: address, url: `${window.location.origin}/broker/invitation?token=${encodeURIComponent(result.token)}` })
      setEmail('')
      request.refresh()
    } catch (failure) { setError(brokerageError(failure, 'Could not create the invitation. Try again.')) }
    finally { setBusy(false) }
  }

  async function revokeInvite() {
    if (!revoke || busy) return
    setBusy(true)
    setDialogError('')
    try { await brokerAPI.revoke(bid, revoke.invitation_id); setRevoke(null); request.refresh() }
    catch (error) { setDialogError(brokerageError(error, 'Could not revoke the invitation. Try again.')) }
    finally { setBusy(false) }
  }

  function refreshTeam() {
    request.refresh()
    team.refresh()
  }

  return <>
    <section className={`${s.card} ${s.section}`}><h2>Invite an agent</h2>
      <p className={s.muted}>Invitation emails aren&apos;t sent yet. You&apos;ll get a link to share, valid for 7 days.</p>
      <form className={s.inviteForm} onSubmit={createInvite}>
        <label>Email<input id="invite" ref={inviteField} className={s.input} type="email" required maxLength={320} value={email}
          onChange={event => setEmail(event.target.value)} disabled={busy || !active} placeholder="agent@example.com" /></label>
        <label>Allocation<input className={s.input} type="number" required min={0} max={MAX_ALLOCATION} value={allocation}
          onChange={event => setAllocation(event.target.value)} disabled={busy || !active} /></label>
        <button className={`${s.button} ${s.primary}`} disabled={busy || !active}>{busy ? 'Creating…' : 'Create invite'}</button>
      </form>
      {billing && !billing.subscription?.active && <p className={s.muted}><Link className="underline" href="/broker/plans">Choose a plan</Link> to invite agents.</p>}
      {error && <p className={s.inlineError} role="alert">{error}</p>}
    </section>
    {request.error ? <div className={s.error} role="alert">Could not load agents. <button className={s.button} onClick={request.retry}>Try again</button></div> : !request.data ? <BrokerAgentsSkeleton /> : <>
      <section className={`${s.card} ${s.section}`}><h2>Team</h2>{request.data.items.length ? <table className={s.table}>
        <thead><tr>{['Agent', 'Role', 'Allocation', 'Portfolio', 'Actions'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{request.data.items.map(agent => <Row key={`${agent.user_id}:${agent.revision}`} agent={agent} bid={bid} refresh={refreshTeam}
          lastBroker={agent.role === 'broker' && agent.active && team.data === 1} />)}</tbody>
      </table> : <p className={s.muted}>No team members on this page.</p>}</section>
      <section className={`${s.card} ${s.section}`}><h2>Pending invitations</h2>{request.data.invitations.length ? <table className={s.table}>
        <thead><tr>{['Email', 'Allocation', 'Expires', 'Actions'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{request.data.invitations.map(item => <tr key={item.invitation_id}>
          <td data-label="Email">{item.email}</td><td data-label="Allocation">{item.property_limit} properties</td><td data-label="Expires">Expires {brokerageDate(item.expires_at)}</td>
          <td data-label="Actions"><button className={s.button} onClick={() => { setDialogError(''); setRevoke(item) }}>Revoke</button></td>
        </tr>)}</tbody>
      </table> : <p className={s.muted}>No pending invitations on this page.</p>}</section>
      {Boolean(offset || request.data.items.length === PAGE_SIZE || request.data.invitations.length === PAGE_SIZE) && <div className={s.dialogActions}>
        <button className={s.button} disabled={!offset} onClick={() => setOffset(value => value - PAGE_SIZE)}>Previous page</button>
        <button className={s.button} disabled={request.data.items.length < PAGE_SIZE && request.data.invitations.length < PAGE_SIZE} onClick={() => setOffset(value => value + PAGE_SIZE)}>Next page</button>
      </div>}
    </>}
    {invite && <BrokerDialog title="Invite created" onClose={() => setInvite(null)}>
      <p>Share this link with <strong>{invite.email}</strong>. It&apos;s shown only once and works for 7 days. We don&apos;t email it, so send it yourself.</p>
      <label className={s.dialogField}>Invitation link<input className={s.input} value={invite.url} readOnly onFocus={event => event.target.select()} /></label>
      {dialogError && <p className={s.inlineError} role="alert">{dialogError}</p>}
      <div className={s.dialogActions}><button className={s.button} onClick={async () => {
        try { await copyText(invite.url); setCopied(true); setDialogError('') }
        catch { setDialogError('Could not copy the link. Select it and copy it manually.') }
      }}>{copied ? 'Copied' : 'Copy link'}</button><button className={`${s.button} ${s.primary}`} onClick={() => setInvite(null)}>Done</button></div>
    </BrokerDialog>}
    {revoke && <BrokerDialog title="Revoke invitation?" onClose={() => { if (!busy) setRevoke(null) }}>
      <p>The link for <strong>{revoke.email}</strong> will stop working.</p>
      {dialogError && <p className={s.inlineError} role="alert">{dialogError}</p>}
      <div className={s.dialogActions}><button className={s.button} disabled={busy} onClick={() => setRevoke(null)}>Cancel</button>
        <button className={`${s.button} ${s.danger}`} disabled={busy} onClick={() => void revokeInvite()}>Revoke invitation</button></div>
    </BrokerDialog>}
  </>
}
