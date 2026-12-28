'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { brokerAPI, type Action, type BrokerProperty, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, daysAgo } from './broker-copy'
import { BrokerEnrollment } from './broker-enrollment'
import { OperationDialog, OperationToast } from './broker-operation-dialog'
import { actionName, AgentFilter, isPendingProperty, PAGE_SIZE, pageOffset, PortfolioError, PortfolioPager, SearchBox, SELECTION_LIMIT, setFilter, usePortfolioAgents } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import { ClientHome, StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerPropertyRowsSkeleton } from '@/components/skeletons/broker'

const filters = [['', 'All'], ['active', 'Active'], ['broker_hold', 'Pending change'], ['stored', 'Stored']] as const
const titles: Record<string, string> = { '': 'All properties', active: 'Active properties', broker_hold: 'Waiting on a change', stored: 'Stored properties' }

/** The brokerage's homes. With `agentId` it is one agent's book, for the reassign page. */
export default function BrokerProperties({ agentId, onChanged }: { agentId?: string; onChanged?: () => void } = {}) {
  const { membership } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const params = useSearchParams()
  const state = filters.find(([value]) => value === params.get('state'))?.[0] ?? ''
  const agent = agentId ?? (params.get('agent') ?? '').slice(0, 200)
  const search = (params.get('q') ?? '').slice(0, 200)
  const offset = pageOffset(params.get('page'))
  const [selection, setSelection] = useState(new Map<string, BrokerProperty>())
  const [limitNotice, setLimitNotice] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const [result, setResult] = useState<Operation | null>(null)
  const headerCheckbox = useRef<HTMLInputElement>(null)
  const request = useKeyedRequest(JSON.stringify([bid, state, search, agent, offset]), () => brokerAPI.properties(bid, state, search, agent, offset))
  const counts = useKeyedRequest(JSON.stringify([bid, search, agent]), async () => {
    const data = await Promise.all(filters.map(([status]) => brokerAPI.properties(bid, status, search, agent, 0, 1)))
    return new Map(filters.map(([status], index) => [status, data[index].total]))
  })
  const { data: agents, refresh: refreshAgents } = usePortfolioAgents(bid)
  const names = new Map(agents?.map(person => [person.user_id, person.name]))
  const rows = request.data?.items ?? []
  const selectable = rows.filter(row => ['active', 'stored'].includes(row.status))
  const currentById = new Map(rows.map(row => [row.property_id, row]))
  const selected = [...selection.values()].map(row => currentById.get(row.property_id) ?? row)
    .filter(row => ['active', 'stored'].includes(row.status))
  const selectedById = new Map(selected.map(row => [row.property_id, row]))
  const pageCount = selectable.filter(row => selectedById.has(row.property_id)).length
  const allCurrent = selectable.length > 0 && pageCount === selectable.length

  useEffect(() => {
    if (headerCheckbox.current) headerCheckbox.current.indeterminate = pageCount > 0 && !allCurrent
  }, [pageCount, allCurrent])

  function updateSelection(properties: BrokerProperty[], checked: boolean) {
    const next = new Map(selectedById)
    let limited = false
    for (const row of properties) {
      if (!checked) next.delete(row.property_id)
      else if (!next.has(row.property_id)) {
        if (next.size === SELECTION_LIMIT) limited = true
        else next.set(row.property_id, row)
      }
    }
    setSelection(next)
    setLimitNotice(limited)
  }

  function finish(operation: Operation) {
    setResult(operation)
    setAction(null)
    setSelection(new Map())
    setLimitNotice(false)
    request.refresh()
    counts.refresh()
    void refreshAgents()
    onChanged?.()
    window.dispatchEvent(new Event('viano:broker-operations-changed'))
  }

  const why: Record<Action, string> = {
    store: selected.some(row => row.status !== 'active') ? 'Store is available only for Active properties.' : '',
    activate: selected.some(row => row.status !== 'stored') ? 'Reactivate is available only for Stored properties.' : '',
    // Moving a stored home also makes it active again, so that is always called Reactivate.
    reassign: selected.some(row => row.status !== 'active') ? 'Reassign is available only for Active properties. Reactivate stored ones separately.' : '',
  }

  // Only offer what the selection can do; a mixed selection shows every action, disabled, with its reason.
  const mixed = !!why.store && !!why.activate
  const actions = (['store', 'activate', 'reassign'] as const).filter(name => mixed || !why[name])
  const storedView = state === 'stored'
  const columns = storedView ? ['Client / property', 'Last agent', 'Stored on', 'Reason']
    : ['Client / property', agentId ? 'Next touchpoint' : 'Assigned agent', 'Last contact logged', 'Status']

  return <>
    {membership.agent_seat && !agentId && <BrokerEnrollment bid={bid} changed={() => { request.refresh(); counts.refresh() }} />}
    <section className={p.toolbar} aria-label="Property filters">
      <div className={p.filters}>{filters.map(([value, label]) => <button key={label} type="button" aria-pressed={state === value}
        className={p.filterButton} onClick={() => setFilter({ state: value, page: '' })}>{label} {(counts.data?.get(value) ?? (state === value ? request.data?.total : undefined))?.toLocaleString() ?? '…'}</button>)}</div>
      <div className={p.filterFields}><SearchBox label="Search client or address" />{!agentId && <AgentFilter value={agent} agents={agents} />}</div>
    </section>
    {storedView && <p className={s.note}>Stored properties keep their documents, systems and history. They get no outreach and do not count toward your property limit.</p>}
    {request.error ? <PortfolioError retry={request.retry}>Could not load brokerage properties.</PortfolioError> : !request.data ?
      <BrokerPropertyRowsSkeleton /> : !rows.length ?
      <section className={`${s.card} ${p.empty}`}>{search || (agent && !agentId) || state ? 'No properties match these filters.' : agentId ? 'This agent has no properties.' : 'Properties appear here when agents join or add homes.'}</section> :
      <section className={`${s.card} ${p.tableCard}`} aria-label="Brokerage properties"><h2>{titles[state]}</h2>
        <label className={p.mobilePageSelect}><span className={p.check}><input type="checkbox" aria-label="Select current page" disabled={!selectable.length}
          checked={allCurrent} onChange={event => updateSelection(selectable, event.target.checked)} /></span>Select current page</label>
        <table className={`${s.table} ${p.propertiesTable}`}><thead><tr>
          <th scope="col"><label className={p.check}><input ref={headerCheckbox} type="checkbox" aria-label="Select current page" disabled={!selectable.length}
            checked={allCurrent} onChange={event => updateSelection(selectable, event.target.checked)} /></label></th>
          {columns.map(label => <th scope="col" key={label}>{label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th>
        </tr></thead><tbody>{rows.map(row => {
          const lastAgent = names.get(row.stored?.agent_id ?? row.user_id) ?? '—'
          return <tr key={row.property_id}>
            <td className={p.checkCell}><label className={p.check}><input type="checkbox" aria-label={`Select ${row.address || row.name}`}
              disabled={!selectable.includes(row)} checked={selectedById.has(row.property_id)}
              onChange={event => updateSelection([row], event.target.checked)} /></label></td>
            <td data-label="Client / property"><ClientHome name={row.client_name} address={row.address || row.name} /></td>
            {storedView ? <>
              <td data-label="Last agent">{lastAgent}</td>
              <td data-label="Stored on">{row.stored ? brokerageDate(row.stored.on) : '—'}</td>
              <td data-label="Reason">{row.stored?.reason || '—'}</td>
            </> : <>
              {agentId ? <td data-label="Next touchpoint">{row.next_touchpoint ? <>{row.next_touchpoint.title}<p className={s.muted}>{row.next_touchpoint.overdue ? 'Overdue since' : 'On'} {brokerageDate(row.next_touchpoint.on)}</p></> : '—'}</td>
                : <td data-label="Assigned agent">{names.get(row.user_id) ?? '—'}</td>}
              <td data-label="Last contact logged">{daysAgo(row.last_contact_on)}</td>
              <td data-label="Status"><StatusBadge status={row.status} />{isPendingProperty(row.status) && <p className={s.muted}>Not selectable while pending</p>}</td>
            </>}
            <td><Link className={s.button} aria-label={`View ${row.address || row.name}`} href={`/broker/properties/${encodeURIComponent(row.property_id)}`}>View property</Link></td>
          </tr>
        })}</tbody></table>
        <PortfolioPager offset={offset} hasNext={offset + PAGE_SIZE < request.data.total} onChange={value => setFilter({ page: value ? String(value / PAGE_SIZE + 1) : '' })} />
      </section>}
    {!!selected.length && <div className={p.selection} role="region" aria-label="Selected properties">
      <div><strong>{selected.length} selected</strong><p role={limitNotice ? 'status' : undefined}>{limitNotice ? 'You can select up to 100 at a time' : mixed ? 'Select active or stored properties, not both.' : 'Nothing is deleted. History stays with each client.'}</p></div>
      <div className={p.selectionActions}><button className={p.clearSelection} onClick={() => { setSelection(new Map()); setLimitNotice(false) }}>Clear</button>
        {actions.map(name => <span key={name} title={why[name] || undefined}>
          <button className={`${s.button} ${name !== 'store' ? s.primary : ''}`} disabled={!!why[name]} onClick={() => setAction(name)}>{actionName[name]} {selected.length}</button>
        </span>)}</div>
    </div>}
    {action && <OperationDialog bid={bid} action={action} properties={selected} agents={agents ?? []} onClose={() => setAction(null)} onComplete={finish} />}
    <OperationToast result={result} onDismiss={() => setResult(null)} />
  </>
}
