import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import b from '@/components/broker/broker-billing.module.css'
import s from '@/components/broker/broker-overview.module.css'
import p from '@/components/broker/broker-portfolio.module.css'

/** Loading layouts of the brokerage pages, on the pages' own styles. Each page and the first load share them. */

const times = (count: number, item: (index: number) => ReactNode) => Array.from({ length: count }, (_, index) => item(index))
const Bar = ({ className = 'h-4 w-full' }: { className?: string }) => <Skeleton className={`max-w-full ${className}`} />

function TableSkeleton({ columns, rows = 5, className = '' }: { columns: string[]; rows?: number; className?: string }) {
  return <table className={`${s.table} ${className}`}>
    <thead><tr>{columns.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{times(rows, row => <tr key={row}>{columns.map((label, index) => <td key={label}><Bar className={index === columns.length - 1 ? 'ml-auto h-9 w-20 rounded-xl' : 'h-4 w-3/4'} />{index === 0 && <Bar className="mt-2 h-3 w-1/2" />}</td>)}</tr>)}</tbody>
  </table>
}

function CardSkeleton({ title, columns, rows }: { title: string; columns: string[]; rows?: number }) {
  return <section className={`${s.card} ${s.section}`}><h2>{title}</h2><TableSkeleton columns={columns} rows={rows} /></section>
}

const StatsSkeleton = ({ labels, className = '' }: { labels: string[]; className?: string }) => <div className={`${s.stats} ${className}`}>{labels.map(label =>
  <div key={label} className={`${s.card} ${s.stat}`}><h2 className={s.label}>{label}</h2><Bar className="h-8 w-16" /><Bar className="h-3 w-full" /></div>)}</div>

export function BrokerOverviewSkeleton() {
  return <>
    <p role="status" aria-label="Loading brokerage" className="sr-only">Loading brokerage</p>
    <StatsSkeleton labels={['Agent seats', 'Active properties', 'Stored properties', 'Clients', 'Touchpoints due', 'Overdue']} />
    <CardSkeleton title="Clients due for a check-in" columns={['Client / property', 'Assigned agent', 'Last contact logged', 'Touchpoint', '']} rows={3} />
    <div className={s.split}><CardSkeleton title="Agent roster" columns={['Agent', 'Clients', 'Due', 'Overdue', 'Last contact', '']} rows={4} />
      <section className={`${s.card} ${s.section}`}><h2>Plan limits</h2><div className={s.limits}>{times(3, index => <Bar key={index} className="h-6" />)}<Bar className="h-11 rounded-xl" /></div></section></div>
  </>
}

/** The team and invitation tables, under the page's search. */
export function BrokerAgentsSkeleton() {
  return <>
    <p role="status" aria-label="Loading agents" className="sr-only">Loading agents</p>
    <CardSkeleton title="All agents" columns={['Agent', 'Clients', 'Active', 'Allocation', 'Stored', 'Due / overdue', '']} />
    <CardSkeleton title="Pending invitations" columns={['Email', 'Allocation', 'Expires', '']} rows={2} />
  </>
}

export function BrokerDeskSkeleton() {
  return <>
    <p role="status" aria-label="Loading agent desk" className="sr-only">Loading agent desk</p>
    <Bar className="h-10 w-72" />
    <StatsSkeleton className={s.statsFive} labels={['Clients', 'Active properties', 'Stored properties', 'Touchpoints due', 'Overdue']} />
    <CardSkeleton title="Touchpoints" columns={['Date', 'Client / property', 'Touchpoint', 'Status']} />
    <CardSkeleton title="Clients" columns={['Client / property', 'Last contact logged', 'Status', '']} />
  </>
}

export function BrokerTouchpointRowsSkeleton() {
  return <section role="status" aria-label="Loading touchpoints" className={`${s.card} ${p.tableCard}`}><TableSkeleton columns={['Date', 'Client / property', 'Assigned agent', 'Touchpoint', 'Status', '']} rows={6} /></section>
}

export function BrokerTouchpointsSkeleton() {
  return <><FiltersSkeleton count={3} /><BrokerTouchpointRowsSkeleton /></>
}

function FiltersSkeleton({ count = 4 }: { count?: number }) {
  return <section className={p.toolbar}><div className={p.filters}>{times(count, index => <Bar key={index} className="h-11 w-28 rounded-lg" />)}</div><div className={p.filterFields}><Bar className="h-11 w-80 rounded-lg" /><Bar className="h-11 w-40 rounded-lg" /></div></section>
}

/** The property rows, under the page's filters. */
export function BrokerPropertyRowsSkeleton() {
  return <section role="status" aria-label="Loading properties" className={`${s.card} ${p.tableCard}`}><TableSkeleton columns={['Client / property', 'Assigned agent', 'Last contact logged', 'Status', '']} rows={6} /></section>
}

export function BrokerPropertiesSkeleton() {
  return <>
    <FiltersSkeleton />
    <BrokerPropertyRowsSkeleton />
  </>
}

export function BrokerPropertySkeleton() {
  return <>
    <p role="status" aria-label="Loading property record" className="sr-only">Loading property record</p>
    <Bar className="h-10 w-80" />
    <div className={s.split}>{[['Home systems', 'Contact history', 'Assignment history'], ['Documents', 'Negotiated wins', 'Interests']].map((titles, column) => <div key={column} className={s.stack}>{titles.map(title =>
      <section key={title} className={`${s.card} ${s.section} ${p.recordCard}`}><h2>{title}</h2><Bar /><Bar className="h-4 w-3/4" /><Bar className="h-4 w-1/2" /></section>)}</div>)}</div>
  </>
}

export function BrokerHistorySkeleton() {
  return <section role="status" aria-label="Loading history" className={`${s.card} ${s.section}`}><h2>History</h2><TableSkeleton columns={['Date', 'Change', 'Reason', 'By']} rows={6} /></section>
}

export function BrokerPlansSkeleton() {
  return <>
    <p role="status" aria-label="Loading brokerage plans" className="sr-only">Loading brokerage plans</p>
    <section className={`${s.card} ${b.card}`}><h2>Current plan</h2><Bar className="h-7 w-48" /><div className={b.usageGrid}><Bar className="h-9" /><Bar className="h-9" /><Bar className="h-9" /></div></section>
    <section className={b.catalog}>{times(3, index => <div key={index} className={`${s.card} ${b.card}`}><Bar className="h-5 w-24" /><Bar className="h-7 w-32" /><Bar /><Bar className="h-4 w-3/4" /><Bar className="h-11 w-full rounded-xl" /></div>)}</section>
    <section className={`${s.card} ${b.card}`}><h2>Need more room?</h2><Bar className="h-4 w-2/3" /><Bar className="h-11 w-full rounded-xl" /><Bar className="h-11 w-40 rounded-xl" /></section>
  </>
}

export function BrokerSettingsSkeleton() {
  return <section role="status" aria-label="Loading brokerage settings" className={`${s.card} ${s.section}`}><h2>Brokerage limits</h2><TableSkeleton columns={['Setting', 'Current value', 'In use', '']} /></section>
}

function contentFor(pathname: string) {
  if (pathname === '/broker/agents') return <BrokerAgentsSkeleton />
  if (pathname.endsWith('/reassign')) return <BrokerPropertiesSkeleton />
  if (pathname.startsWith('/broker/agents/')) return <BrokerDeskSkeleton />
  if (pathname === '/broker/touchpoints') return <BrokerTouchpointsSkeleton />
  if (pathname === '/broker/properties') return <BrokerPropertiesSkeleton />
  if (pathname.startsWith('/broker/properties/')) return <BrokerPropertySkeleton />
  if (pathname === '/broker/activity') return <BrokerHistorySkeleton />
  if (pathname === '/broker/plans') return <BrokerPlansSkeleton />
  if (pathname === '/broker/settings') return <BrokerSettingsSkeleton />
  return <BrokerOverviewSkeleton />
}

export function BrokerPageSkeleton({ pathname }: { pathname: string }) {
  return <div aria-hidden="true" data-page-skeleton={pathname} className="contents">{contentFor(pathname)}</div>
}
