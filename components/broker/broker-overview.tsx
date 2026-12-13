'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeftRight, Archive, Building2, Check, ChevronRight, CreditCard, History, LayoutDashboard, ListTodo, Menu, Settings, UserPlus, Users, X } from 'lucide-react'
import { ThemeToggle } from '@/common/theme/theme-toggle'
import { ApiError } from '@/lib/api'
import { useCurrentUser } from '@/lib/current-user'
import { brokerAPI, type Membership, type Overview, type Operation } from '@/lib/brokerages'
import { useKeyedRequest } from '@/lib/use-keyed-request'
import s from './broker-overview.module.css'

const navigation = [
  ['Overview', '/broker', LayoutDashboard], ['Agents', '/broker/agents', Users],
  ['Properties', '/broker/properties', Building2], ['Operations', '/broker/operations', ListTodo],
  ['History', '/broker/history', History], ['Plans & billing', '/broker/plans', CreditCard],
  ['Settings', '/broker/settings', Settings],
] as const
const shortcuts = [
  ['Invite an agent', 'Grow your team with a new agent.', '/broker/agents#invite', UserPlus],
  ['Reassign properties', 'Move properties between agents.', '/broker/properties', ArrowLeftRight],
  ['Store or activate', 'Manage your active property portfolio.', '/broker/properties', Archive],
  ['See what changed', 'Review your brokerage history.', '/broker/history', History],
] as const
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()

async function loadMembership() {
  try { return (await brokerAPI.me()).membership }
  catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error }
}

async function loadOverview(membership: Membership) {
  // Operations are paginated; the badge must include pending work beyond page one.
  const allOperations = async () => {
    const items: Operation[] = []
    for (let offset = 0; ; offset += 50) {
      const page = await brokerAPI.operations(membership.brokerage_id, offset)
      items.push(...page.items)
      if (page.items.length < 50) return items
    }
  }
  const [overview, billing, operations] = await Promise.all([
    brokerAPI.overview(membership.brokerage_id), brokerAPI.billing(membership.brokerage_id), allOperations(),
  ])
  // Missing counts are an error, never silently rendered as real zero usage.
  for (const field of ['seat_limit', 'seats_reserved', 'property_limit', 'allocated_properties', 'active_properties', 'stored_properties', 'pending_properties'] as const) {
    if (!Number.isFinite(overview[field]) || overview[field] < 0) throw new Error(`Missing brokerage field: ${field}`)
  }
  const pending = operations.filter(operation => operation.state === 'pending')
  let targetName: string | undefined
  if (pending[0]?.target_user_id) {
    for (let offset = 0; ; offset += 50) {
      const page = await brokerAPI.agents(membership.brokerage_id, offset)
      targetName = page.items.find(agent => agent.user_id === pending[0].target_user_id)?.name
      if (targetName || page.items.length < 50) break
    }
  }
  return { overview, billing, pending, targetName }
}

function Chip({ children, tone = 'amber' }: { children: React.ReactNode; tone?: 'amber' | 'green' | 'stored' }) {
  return <span className={`${s.chip} ${s[tone]}`}>{children}</span>
}

function Usage({ label, used, limit, caption }: { label: string; used: number; limit: number; caption: string }) {
  return <article className={`${s.card} ${s.stat}`}><h2 className={s.label}>{label}</h2>
    <p className={s.value}>{used.toLocaleString()}<span> / {limit.toLocaleString()}</span></p>
    <p className={s.muted}>{caption}</p>
    <div className={s.progress} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuenow={used} aria-valuemax={Math.max(used, limit)} aria-valuetext={`${used} of ${limit}`}><span style={{ width: `${limit > 0 ? Math.min(100, used / limit * 100) : 0}%` }} /></div>
  </article>
}

function Stats({ overview, inactive = false }: { overview: Overview; inactive?: boolean }) {
  const d = inactive ? { ...overview, seats_reserved: 0, seat_limit: 0, allocated_properties: 0, property_limit: 0, active_properties: 0, pending_properties: 0, stored_properties: 0 } : overview
  const funded = d.billing_policy === 'brokerage_funded'
  return <section className={`${s.stats} ${inactive ? s.inactive : ''}`} aria-label={inactive ? 'Usage available after choosing a plan' : 'Brokerage statistics'}>
    <Usage label="Agent seats" used={d.seats_reserved} limit={d.seat_limit} caption={`${Math.max(0, d.seat_limit - d.seats_reserved).toLocaleString()} seats left`} />
    <Usage label="Properties allocated" used={d.allocated_properties} limit={d.property_limit} caption={`${Math.max(0, d.property_limit - d.allocated_properties).toLocaleString()} left in the pool`} />
    <article className={`${s.card} ${s.stat}`}><h2 className={s.label}>Portfolio</h2><div className={s.portfolio}>
      {([[d.active_properties, 'Active', 'green'], [d.pending_properties, 'Pending change', 'amber'], [d.stored_properties, 'Stored', 'stored']] as const).map(([count, label, tone]) => <div key={label}><p className={`${s.value} ${s[`${tone}Text`]}`}>{count.toLocaleString()}</p><Chip tone={tone}>{label}</Chip></div>)}
    </div></article>
    <article className={`${s.card} ${s.stat}`}><h2 className={s.label}>Who pays</h2><p className={s.payer}>{inactive ? 'No active plan' : funded ? 'Brokerage-funded' : d.billing_policy === 'individual_subscriptions' ? 'Agent-funded' : 'Not specified'}</p><p className={s.muted}>{inactive ? 'Choose a plan to get started.' : funded ? 'Your brokerage covers agents within their allocations.' : d.billing_policy === 'individual_subscriptions' ? 'Agents manage their own subscriptions.' : 'Review your billing settings.'}</p></article>
  </section>
}

function Skeleton() {
  return <div role="status" aria-label="Loading brokerage" className={s.loading}><div className={s.stats}>{[0, 1, 2, 3].map(i => <div key={i} className={`${s.card} ${s.stat}`}><div className={s.skeleton} /><div className={s.skeleton} /><div className={s.skeleton} /></div>)}</div><div className={s.bottom}>{[0, 1].map(i => <div className={`${s.card} ${s.skeletonPanel}`} key={i}><div className={s.skeleton} /><div className={s.skeleton} /><div className={s.skeleton} /></div>)}</div></div>
}

export default function BrokerOverview() {
  const router = useRouter()
  const membership = useKeyedRequest('broker-overview-membership', loadMembership)
  const broker = membership.data
  const allowed = broker?.role === 'broker' && broker.can_manage
  const request = useKeyedRequest(allowed ? broker.brokerage_id : null, () => loadOverview(broker!))
  const { data: user } = useCurrentUser()
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => { if (!membership.isLoading && !membership.error && !allowed) router.replace('/dashboard') }, [membership.isLoading, membership.error, allowed, router])
  const data = request.data
  const subscription = data?.billing.subscription
  const active = !!subscription?.active
  const testPlan = active && subscription.mode === 'test'
  const plan = data?.billing.plans.find(plan => plan.slug === subscription?.plan)
  const planName = plan?.name || subscription?.plan || 'Brokerage plan'
  const end = subscription?.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : null
  const userName = user ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() : ''
  const error = membership.error || request.error
  const pending = active ? data?.pending ?? [] : []
  const first = pending[0]
  const blockerCount = first?.blockers.reduce((sum, blocker) => sum + blocker.count, 0) ?? 0
  return <div className={s.shell}>
    <aside className={s.sidebar}>
      <Link className={s.logo} href="/broker" aria-label="Viano brokerage overview"><Check aria-hidden="true" /><span>viano</span></Link>
      <button className={s.menuButton} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="broker-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
      <div className={s.company} title={broker?.name}><span className={s.companyTile}>{broker ? initials(broker.name) : <Building2 size={18} />}</span><div className={s.sidebarText}><strong>{broker?.name || 'Your brokerage'}</strong><small>Brokerage · Broker</small></div></div>
      <nav id="broker-navigation" aria-label="Brokerage navigation" className={`${s.nav} ${menuOpen ? s.navOpen : ''}`}>
        {navigation.map(([label, href, Icon]) => <Link key={href} href={href} title={label} aria-label={label} aria-current={href === '/broker' ? 'page' : undefined} onClick={() => setMenuOpen(false)}><Icon size={18} aria-hidden="true" /><span className={s.navText}>{label}</span>{label === 'Operations' && pending.length > 0 && <span className={s.badge}>{pending.length}</span>}</Link>)}
      </nav>
      <div className={s.sidebarBottom}>{testPlan && <div className={s.testBox}><strong>Test plan — no payment</strong><p>{planName}{end ? ` · ends ${end}` : ''}</p></div>}
        <div className={s.user} title={userName || 'Broker'}><span className={s.avatar}>{initials(userName) || <Users size={18} />}</span><div className={s.sidebarText}><strong>{userName || 'Broker'}</strong><small>Broker</small></div></div>
      </div>
    </aside>
    <div className={s.column}><header className={s.header}><div><p className={s.muted}>{broker?.name || 'Your brokerage'}</p><h1>Overview</h1></div><div className={s.headerActions}>{testPlan && <Chip>Test plan — no payment</Chip>}<ThemeToggle />{active && !error ? <Link className={`${s.button} ${s.primary}`} href="/broker/agents#invite">Invite agent</Link> : <button className={`${s.button} ${s.primary}`} disabled>Invite agent</button>}</div></header>
      <main className={s.main}>
        {error ? <section className={`${s.card} ${s.error}`} role="alert"><p>Couldn&apos;t load your brokerage.</p><button className={s.button} onClick={() => { if (membership.error) membership.retry(); else request.retry() }}>Try again</button></section> : !data || !allowed ? <Skeleton /> : <>
          {!active && <section className={`${s.card} ${s.noPlan}`}><span className={s.emptyIcon}><Building2 size={30} aria-hidden="true" /></span><h2>Pick a plan to start your brokerage</h2><p>Choose a plan to invite your agents, allocate properties, and manage your brokerage in one place.</p><Link className={`${s.button} ${s.primary}`} href="/broker/plans">See plans</Link></section>}
          <Stats overview={data.overview} inactive={!active} />
          {active && <>
            {first && <section className={`${s.card} ${s.pending}`} aria-label="Pending operation"><Chip>Pending</Chip><p>{first.action === 'reassign' ? 'Reassign' : first.action === 'store' ? 'Storage' : first.action === 'activate' ? 'Activation' : 'Change'} of {first.property_ids.length} {first.property_ids.length === 1 ? 'property' : 'properties'}{data.targetName ? ` to ${data.targetName}` : ''} {blockerCount ? `is waiting on ${blockerCount} ${blockerCount === 1 ? 'thing' : 'things'}.` : 'is pending.'}</p><Link className={s.button} href="/broker/operations">View operation</Link></section>}
            <div className={s.bottom}><section className={`${s.card} ${s.plan}`}><h2>Your plan</h2><p className={s.planName}>{planName}</p><p className={s.price}>{new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(subscription!.monthly_price_cents / 100)} <span>/ month</span></p><p className={s.muted}>{testPlan ? `Test plan — no payment${end ? `. Ends ${end}.` : '.'}` : end ? `Current period ends ${end}.` : 'Your current brokerage subscription.'}</p><p>{data.overview.seat_limit.toLocaleString()} agent seats · {data.overview.property_limit.toLocaleString()} active properties</p><Link className={s.button} href="/broker/plans">Manage plan</Link></section>
              <section className={`${s.card} ${s.shortcuts}`}><h2>Shortcuts</h2>{shortcuts.map(([title, subtitle, href, Icon]) => <Link key={title} href={href}><Icon size={18} aria-hidden="true" /><span><strong>{title}</strong><small>{subtitle}</small></span><ChevronRight size={18} aria-hidden="true" /></Link>)}</section>
            </div>
          </>}
        </>}
      </main>
    </div>
  </div>
}
