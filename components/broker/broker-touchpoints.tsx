'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { brokerAPI, type Touchpoint, type TouchpointView } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate } from './broker-copy'
import { AgentFilter, PAGE_SIZE, PortfolioError, PortfolioPager, SearchBox, pageOffset, setFilter, usePortfolioAgents } from './broker-portfolio-ui'
import { useBrokerWorkspace } from './broker-shell'
import { ClientHome } from './broker-ui'
import s from './broker-overview.module.css'
import p from './broker-portfolio.module.css'
import { BrokerTouchpointRowsSkeleton } from '@/components/skeletons/broker'

const views: [view: TouchpointView, tab: string, title: string, empty: string][] = [
  ['due', 'Due this month', 'Due this month', 'Nothing is due this month.'],
  ['overdue', 'Overdue', 'Overdue from earlier months', 'Nothing is overdue.'],
  ['contacted', 'Contacted this month', 'Contacted this month', 'No contacts logged this month yet.'],
]
const status = { due: ['Due', s.amber], overdue: ['Overdue', s.red], contacted: ['Contacted', s.green] } as const

/** Read only: a broker sees what is due and who owns it, never a send button or the message. */
export function TouchpointTable({ items, names, view = true }: { items: Touchpoint[]; names?: ReadonlyMap<string, string>; view?: boolean }) {
  return <table className={s.table}>
    <thead><tr>{['Date', 'Client / property', ...(names ? ['Assigned agent'] : []), 'Touchpoint', 'Status'].map(label => <th scope="col" key={label}>{label}</th>)}
      {view && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
    <tbody>{items.map(item => <tr key={item.item_id}>
      <td data-label="Date"><time dateTime={item.on}>{brokerageDate(item.on)}</time></td>
      <td data-label="Client / property"><ClientHome name={item.client_name} address={item.address} /></td>
      {names && <td data-label="Assigned agent">{names.get(item.user_id) ?? '—'}
        {item.contacted_by && item.contacted_by !== item.user_id && <p className={s.muted}>Contacted by {names.get(item.contacted_by) ?? 'a former agent'}</p>}</td>}
      <td data-label="Touchpoint">{item.title}</td>
      <td data-label="Status"><span className={`${s.chip} ${status[item.status][1]}`}>{status[item.status][0]}</span></td>
      {view && <td><Link className={s.button} href={`/broker/properties/${encodeURIComponent(item.property_id)}`} aria-label={`View ${item.address}`}>View property</Link></td>}
    </tr>)}</tbody>
  </table>
}

export default function BrokerTouchpoints() {
  const { membership } = useBrokerWorkspace()
  const bid = membership.brokerage_id
  const params = useSearchParams()
  const [view, , title, empty] = views.find(([name]) => name === params.get('view')) ?? views[0]
  const agent = (params.get('agent') ?? '').slice(0, 200)
  const search = (params.get('q') ?? '').slice(0, 200)
  const offset = pageOffset(params.get('page'))
  const request = useKeyedRequest(JSON.stringify([bid, view, agent, search, offset]), () => brokerAPI.touchpoints(bid, view, agent, search, offset))
  const { data: agents } = usePortfolioAgents(bid)
  const data = request.data

  return <>
    <section className={p.toolbar} aria-label="Touchpoint filters">
      <div className={p.filters}>{views.map(([name, tab]) => <button key={name} type="button" aria-pressed={view === name} className={p.filterButton}
        onClick={() => setFilter({ view: name === 'due' ? '' : name, page: '' })}>{tab} {data?.counts[name] ?? '…'}</button>)}</div>
      <div className={p.filterFields}><SearchBox label="Search client or address" /><AgentFilter value={agent} agents={agents} /></div>
    </section>
    {request.error ? <PortfolioError retry={request.retry}>Could not load touchpoints.</PortfolioError> : !data ? <BrokerTouchpointRowsSkeleton /> :
      <section className={`${s.card} ${p.tableCard}`} aria-label={title}><h2>{title}</h2>
        {data.items.length ? <TouchpointTable items={data.items} names={new Map(agents?.map(person => [person.user_id, person.name]))} />
          : <p className={p.empty}>{search || agent ? 'No touchpoints match these filters.' : empty}</p>}
        <PortfolioPager offset={offset} hasNext={offset + PAGE_SIZE < data.total} onChange={value => setFilter({ page: value ? String(value / PAGE_SIZE + 1) : '' })} />
      </section>}
  </>
}
