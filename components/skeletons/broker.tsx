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

export function BrokerOverviewSkeleton() {
  return <>
    <p role="status" aria-label="Loading brokerage" className="sr-only">Loading brokerage</p>
    <div className={s.stats}>{['Seats', 'Allocated', 'Portfolio', 'Funding'].map(label => <div key={label} className={`${s.card} ${s.stat}`}><h2 className={s.label}>{label}</h2><Bar className="mt-3 h-8 w-24" /><Bar className="mt-3 h-3 w-full" /></div>)}</div>
    <div className={s.bottom}>{['Your plan', 'Shortcuts'].map(title => <div key={title} className={s.card}><h2>{title}</h2><div className="space-y-4"><Bar className="h-5 w-1/2" /><Bar /><Bar className="h-4 w-3/4" /><Bar className="h-11 w-36 rounded-xl" /></div></div>)}</div>
  </>
}

/** The team and invitation tables, under the page's invite form. */
export function BrokerAgentsSkeleton() {
  return <>
    <p role="status" aria-label="Loading agents" className="sr-only">Loading agents</p>
    <section className={`${s.card} ${s.section}`}><h2>Team</h2><TableSkeleton columns={['Agent', 'Role', 'Allocation', 'Portfolio', 'Actions']} rows={4} /></section>
    <section className={`${s.card} ${s.section}`}><h2>Pending invitations</h2><TableSkeleton columns={['Email', 'Allocation', 'Expires', 'Actions']} rows={2} /></section>
  </>
}

/** The property rows, under the page's filters. */
export function BrokerPropertyRowsSkeleton() {
  return <section role="status" aria-label="Loading properties" className={`${s.card} ${p.tableCard}`}><TableSkeleton columns={['Property', 'Client', 'Agent', 'Status', 'Open']} rows={6} /></section>
}

export function BrokerPropertiesSkeleton() {
  return <>
    <section className={`${s.card} ${p.toolbar}`}><div className={p.filters}>{times(4, index => <Bar key={index} className="h-11 w-24 rounded-xl" />)}</div><div className={p.filterFields}><Bar className="h-11 w-40 rounded-xl" /><Bar className="h-11 w-52 rounded-xl" /></div></section>
    <BrokerPropertyRowsSkeleton />
  </>
}

export function BrokerPropertySkeleton() {
  return <>
    <p role="status" aria-label="Loading property record" className="sr-only">Loading property record</p>
    <Bar className="h-14 w-full rounded-2xl" />
    <section className={`${s.card} ${s.section} space-y-3`}><Bar className="h-6 w-20 rounded-full" /><Bar className="h-7 w-80" /><div className="flex flex-wrap gap-6">{times(4, index => <Bar key={index} className="h-9 w-28" />)}</div></section>
    <div className={p.recordGrid}>{['Home systems', 'Documents', 'Contact history', 'Improvements and interests', 'Brokerage history for this property'].map(title => <section key={title} className={`${s.card} ${s.section} ${p.recordCard}`}><h2>{title}</h2><Bar /><Bar className="h-4 w-3/4" /><Bar className="h-4 w-1/2" /></section>)}</div>
  </>
}

export function BrokerOperationsSkeleton() {
  return <section role="status" aria-label="Loading operations" className={`${s.card} ${p.tableCard}`}><TableSkeleton className={p.operationsTable} columns={['Action', 'Properties', 'Target agent', 'State', 'Waiting on', 'Started', 'Actions']} /></section>
}

export function BrokerHistorySkeleton() {
  return <section role="status" aria-label="Loading history" className={`${s.card} ${s.section}`}><div className={p.timeline}>{times(6, index => <div key={index} className={p.timelineRow}><Bar className="h-4 w-20 max-md:col-start-2 max-md:row-start-2" /><span className={p.timelineDot} /><div className="space-y-2"><Bar className="h-4 w-1/2" /><Bar className="h-3 w-3/4" /></div></div>)}</div></section>
}

export function BrokerPlansSkeleton() {
  return <>
    <p role="status" aria-label="Loading brokerage plans" className="sr-only">Loading brokerage plans</p>
    <section className={`${s.card} ${b.card}`}><h2>Current plan</h2><Bar className="h-7 w-48" /><div className={b.usageGrid}><Bar className="h-9" /><Bar className="h-9" /></div></section>
    <section className={b.catalog}>{times(3, index => <div key={index} className={`${s.card} ${b.card}`}><Bar className="h-5 w-24" /><Bar className="h-7 w-32" /><Bar /><Bar className="h-4 w-3/4" /><Bar className="h-11 w-full rounded-xl" /></div>)}</section>
    <section className={`${s.card} ${b.card}`}><h2>Custom quote</h2><Bar className="h-4 w-2/3" /><Bar className="h-11 w-full rounded-xl" /><Bar className="h-11 w-40 rounded-xl" /></section>
  </>
}

export function BrokerSettingsSkeleton() {
  return <section role="status" aria-label="Loading brokerage settings" className={`${s.card} ${b.card}`}><h2>Company settings</h2><div className={b.settings}>{times(4, index => <div key={index}><Bar className="h-4 w-28" /><Bar className="h-4 w-1/2" /></div>)}</div></section>
}

function contentFor(pathname: string) {
  if (pathname === '/broker/agents') return <>
    <section className={`${s.card} ${s.section}`}><h2>Invite an agent</h2><div className={s.inviteForm}><Bar className="h-16 rounded-xl" /><Bar className="h-16 rounded-xl" /><Bar className="h-11 w-32 rounded-xl" /></div></section>
    <BrokerAgentsSkeleton />
  </>
  if (pathname === '/broker/properties') return <BrokerPropertiesSkeleton />
  if (pathname.startsWith('/broker/properties/')) return <BrokerPropertySkeleton />
  if (pathname === '/broker/operations') return <BrokerOperationsSkeleton />
  if (pathname === '/broker/history') return <BrokerHistorySkeleton />
  if (pathname === '/broker/plans') return <BrokerPlansSkeleton />
  if (pathname === '/broker/settings') return <BrokerSettingsSkeleton />
  return <BrokerOverviewSkeleton />
}

export function BrokerPageSkeleton({ pathname }: { pathname: string }) {
  return <div aria-hidden="true" data-page-skeleton={pathname} className="contents">{contentFor(pathname)}</div>
}
