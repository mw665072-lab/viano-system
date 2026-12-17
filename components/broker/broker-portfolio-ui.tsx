'use client'

import { brokerAPI, type Agent, type BrokerProperty } from '@/lib/brokerages'
import { useSharedRequest } from '@/lib/shared-request'
import { blockerLabel } from './broker-copy'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'

export const PAGE_SIZE = 50
export const SELECTION_LIMIT = 100
export const actionName = { store: 'Store', activate: 'Activate', reassign: 'Reassign' }
export const actionResult = { store: 'stored', activate: 'activated', reassign: 'reassigned' }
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
