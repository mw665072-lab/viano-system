'use client'

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
import { brokerAPI, type Agent, type BrokerProperty } from '@/lib/brokerages'
import { useSharedRequest } from '@/lib/shared-request'
import { blockerLabel } from './broker-copy'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'

export const PAGE_SIZE = 50
export const SELECTION_LIMIT = 100
export const actionName = { store: 'Store', activate: 'Reactivate', reassign: 'Reassign' }
export const actionResult = { store: 'stored', activate: 'reactivated', reassign: 'reassigned' }
export const isPendingProperty = (status: string) => ['broker_hold', 'pending_change', 'pending'].includes(status)

export function usePortfolioAgents(bid: string) {
  return useSharedRequest(`broker:portfolio-agents:${bid}`, async () => {
    const agents: Agent[] = []
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { items } = await brokerAPI.agents(bid, offset)
      agents.push(...items)
      if (items.length < PAGE_SIZE) return agents
    }
  }, { maxAge: 10_000 })
}

/** Change the page's query string; the page reads its filters back from the URL. */
export function setFilter(changes: Record<string, string>, replace = false) {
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

export function pageOffset(value: string | null) {
  const page = Number(value)
  return Number.isSafeInteger(page) && page > 1 && page <= 1_000_000 ? (page - 1) * PAGE_SIZE : 0
}

/** A search box that writes `?q=` after a short pause and follows back/forward. */
export function SearchBox({ label }: { label: string }) {
  const search = (useSearchParams().get('q') ?? '').slice(0, 200)
  const [draft, setDraft] = useState({ from: search, value: search })
  const next = draft.from === search ? draft.value : search
  useEffect(() => {
    if (next.trim() === search) return
    const timer = window.setTimeout(() => setFilter({ q: next.trim(), page: '' }, true), 250)
    return () => window.clearTimeout(timer)
  }, [next, search])
  return <label className={p.search}><Search size={18} aria-hidden /><input aria-label={label} placeholder={label} type="search" maxLength={200}
    value={next} onChange={event => setDraft({ from: search, value: event.target.value })} /></label>
}

export function AgentFilter({ value, agents }: { value: string; agents?: Agent[] }) {
  const people = agents?.filter(person => person.agent_seat || person.active_properties + person.stored_properties > 0) ?? []
  return <label className={p.agentFilter}><span>Agent</span><select aria-label="Assigned agent" value={value}
    onChange={event => setFilter({ agent: event.target.value, page: '' })}>
    <option value="">All agents</option>
    {value && !people.some(person => person.user_id === value) && <option value={value}>Selected agent</option>}
    {people.map(person => <option value={person.user_id} key={person.user_id}>{person.name}</option>)}
  </select></label>
}

export function propertyPlace(property: BrokerProperty) {
  return property.location?.trim() || ''
}

export function PortfolioError({ children, retry }: { children: React.ReactNode; retry?: () => void }) {
  return <div role="alert" className={p.alert}>{children}{retry && <button type="button" className={s.button} onClick={retry}>Try again</button>}</div>
}

export function PortfolioPager({ offset, hasNext, onChange, labels = ['Previous', 'Next'] }: {
  offset: number; hasNext: boolean; onChange: (value: number) => void; labels?: [string, string]
}) {
  if (!offset && !hasNext) return null
  return <nav className={p.pager} aria-label="Pagination">
    <button className={s.button} disabled={!offset} onClick={() => onChange(Math.max(0, offset - PAGE_SIZE))}>{labels[0]}</button>
    <span>Page {offset / PAGE_SIZE + 1}</span>
    <button className={s.button} disabled={!hasNext} onClick={() => onChange(offset + PAGE_SIZE)}>{labels[1]}</button>
  </nav>
}

export function BlockerList({ blockers }: { blockers: { code: string; count: number }[] }) {
  return <ul className={p.blockers}>{blockers.map(item => <li key={item.code}><span>{blockerLabel(item.code)}</span><span className={`${s.chip} ${s.amber}`}>{item.count}</span></li>)}</ul>
}
