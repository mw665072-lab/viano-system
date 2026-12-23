'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { brokerAPI, type Action, type BrokerProperty, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { BrokerEnrollment } from './broker-enrollment'
import { OperationDialog, OperationToast } from './broker-operation-dialog'
import { actionName, isPendingProperty, PAGE_SIZE, PortfolioError, PortfolioPager, propertyPlace, SELECTION_LIMIT, usePortfolioAgents } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import { StatusBadge } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerPropertyRowsSkeleton } from '@/components/skeletons/broker'

const filters = [['', 'All'], ['active', 'Active'], ['broker_hold', 'Pending change'], ['stored', 'Stored']] as const

function setFilter(changes: Record<string, string>, replace = false) {
  const url = new URL(window.location.href)
  Object.entries(changes).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  })
  const next = url.pathname + url.search
  if (next === window.location.pathname + window.location.search) return
  if (replace) window.history.replaceState(null, '', next)
  else window.history.pushState(null, '', next)
}

export default function BrokerProperties() {
  const { membership } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const params = useSearchParams()
  const state = filters.find(([value]) => value === params.get('state'))?.[0] ?? ''
  const agent = (params.get('agent') ?? '').slice(0, 200)
  const search = (params.get('q') ?? '').slice(0, 200)
  const rawPage = Number(params.get('page'))
  const offset = Number.isSafeInteger(rawPage) && rawPage > 1 && rawPage <= 1_000_000 ? (rawPage - 1) * PAGE_SIZE : 0
  const [draft, setDraft] = useState({ from: search, value: search })
  const nextSearch = draft.from === search ? draft.value : search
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
  const { data: agents } = usePortfolioAgents(bid)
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
    if (nextSearch.trim() === search) return
    const timer = window.setTimeout(() => setFilter({ q: nextSearch.trim(), page: '' }, true), 250)
    return () => window.clearTimeout(timer)
  }, [nextSearch, search])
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
    window.dispatchEvent(new Event('viano:broker-operations-changed'))
  }

  const why: Record<Action, string> = {
    store: selected.some(row => row.status !== 'active') ? 'Store is available only for Active properties.' : '',
    activate: selected.some(row => row.status !== 'stored') ? 'Activate is available only for Stored properties.' : '',
    reassign: selected.some(row => !['stored', 'active'].includes(row.status)) ? 'A selected property cannot be reassigned while pending.' : '',
  }

  return <>
    {membership.agent_seat && <BrokerEnrollment bid={bid} changed={() => { request.refresh(); counts.refresh() }} />}
    <section className={`${s.card} ${p.toolbar}`} aria-label="Property filters">
      <div className={p.filters}>{filters.map(([value, label]) => <button key={label} type="button" aria-pressed={state === value}
        className={p.filterButton} onClick={() => setFilter({ state: value, page: '' })}>{label} · {counts.data?.get(value) ?? (state === value ? request.data?.total ?? '…' : '…')}</button>)}</div>
      <div className={p.filterFields}>
        <label className={p.agentFilter}><span>Agent:</span><select aria-label="Assigned agent" value={agent}
          onChange={event => setFilter({ agent: event.target.value, page: '' })}>
          <option value="">All</option>
          {agent && !names.has(agent) && <option value={agent}>Selected agent</option>}
          {agents?.map(person => <option value={person.user_id} key={person.user_id}>{person.name}</option>)}
        </select></label>
        <label className={p.search}><Search size={18} aria-hidden /><input aria-label="Search name or address" placeholder="Search name or address"
          type="search" maxLength={200} value={nextSearch} onChange={event => setDraft({ from: search, value: event.target.value })} /></label>
      </div>
    </section>
    {request.error ? <PortfolioError retry={request.retry}>Could not load brokerage properties.</PortfolioError> : !request.data ?
      <BrokerPropertyRowsSkeleton /> : !rows.length ?
      <section className={`${s.card} ${p.empty}`}>{search || agent || state ? 'No properties match these filters.' : 'Properties appear here when agents join or add homes.'}</section> :
      <section className={`${s.card} ${p.tableCard}`} aria-label="Brokerage properties">
        <label className={p.mobilePageSelect}><span className={p.check}><input type="checkbox" aria-label="Select current page" disabled={!selectable.length}
          checked={allCurrent} onChange={event => updateSelection(selectable, event.target.checked)} /></span>Select current page</label>
        <table className={`${s.table} ${p.propertiesTable}`}><thead><tr>
          <th scope="col"><label className={p.check}><input ref={headerCheckbox} type="checkbox" aria-label="Select current page" disabled={!selectable.length}
            checked={allCurrent} onChange={event => updateSelection(selectable, event.target.checked)} /></label></th>
          {['Property', 'Client', 'Agent', 'Status', 'Open'].map(label => <th scope="col" key={label}>{label}</th>)}
        </tr></thead><tbody>{rows.map(row => <tr key={row.property_id}>
          <td className={p.checkCell}><label className={p.check}><input type="checkbox" aria-label={`Select ${row.address || row.name}`}
            disabled={!selectable.includes(row)} checked={selectedById.has(row.property_id)}
            onChange={event => updateSelection([row], event.target.checked)} /></label></td>
          <td data-label="Property"><strong>{row.address || row.name}</strong>{propertyPlace(row) && <p className={s.muted}>{propertyPlace(row)}</p>}</td>
          <td data-label="Client">{row.client_name ?? '—'}</td>
          <td data-label="Agent">{names.get(row.user_id) ?? '—'}</td>
          <td data-label="Status"><StatusBadge status={row.status} />{isPendingProperty(row.status) && <p className={s.muted}>Not selectable while pending</p>}</td>
          <td><Link className={s.button} aria-label={`Open ${row.address || row.name}`} href={`/broker/properties/${encodeURIComponent(row.property_id)}`}>Open</Link></td>
        </tr>)}</tbody></table>
        <PortfolioPager offset={offset} hasNext={offset + PAGE_SIZE < request.data.total} onChange={value => setFilter({ page: value ? String(value / PAGE_SIZE + 1) : '' })} />
      </section>}
    {!!selected.length && <div className={p.selection} role="region" aria-label="Selected properties">
      <div><strong>{selected.length} selected · up to 100 at a time</strong>{limitNotice && <p role="status">You can select up to 100 at a time</p>}</div>
      <div className={p.selectionActions}>{(['store', 'activate', 'reassign'] as const).map(name => <span key={name} title={why[name] || undefined}>
        <button className={`${s.button} ${name === 'reassign' ? s.primary : ''}`} disabled={!!why[name]} onClick={() => setAction(name)}>{actionName[name]}</button>
      </span>)}<button className={p.clearSelection} onClick={() => { setSelection(new Map()); setLimitNotice(false) }}>Clear</button></div>
    </div>}
    {action && <OperationDialog bid={bid} action={action} properties={selected} agents={agents ?? []} onClose={() => setAction(null)} onComplete={finish} />}
    <OperationToast result={result} onDismiss={() => setResult(null)} />
  </>
}
