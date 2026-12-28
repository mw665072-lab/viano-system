'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Activity, CalendarDays, CreditCard, House, LogOut, Menu, SlidersHorizontal, UserRound, Users } from 'lucide-react'
import { BrokerPageSkeleton } from '@/components/skeletons/broker'
import { Skeleton } from '@/components/ui/skeleton'
import { ThemeToggle } from '@/common/theme/theme-toggle'
import { ApiError, clearAuth, isAuthenticated } from '@/lib/api'
import { brokerAPI, type BrokerageBilling, type Membership, type Operation, type Overview } from '@/lib/brokerages'
import { useCurrentUser } from '@/lib/current-user'
import { useKeyedRequest, type KeyedRequest } from '@/lib/use-keyed-request'
import { brokerageDate, brokerageInitials } from './broker-copy'
import { BrokerDialog, PageHeading, ReadOnlyBadge } from './broker-ui'
import s from './broker-overview.module.css'

const navigation = [
  ['Brokerage Dashboard', '/broker', House], ['Agents', '/broker/agents', Users],
  ['Clients', '/broker/properties', UserRound], ['Touchpoints', '/broker/touchpoints', CalendarDays],
  ['Activity', '/broker/activity', Activity], ['Billing & Plans', '/broker/plans', CreditCard],
  ['Settings', '/broker/settings', SlidersHorizontal],
] as const
const headings: Record<string, [title: string, subtitle: string]> = {
  '/broker': ['Team overview', 'Your agents, their clients and what is due this month.'],
  '/broker/agents': ['Agents', 'Search an agent, set their property allocation, or move their clients.'],
  '/broker/properties': ['Clients', 'Every property your agents have added to the brokerage.'],
  '/broker/touchpoints': ['Touchpoints', 'What your agents have due. Only the assigned agent can send a message.'],
  '/broker/activity': ['Activity', 'Changes still in progress, and a record of what your team has done.'],
  '/broker/plans': ['Billing & Plans', 'Your plan, what it covers and how to change it.'],
  '/broker/settings': ['Settings', 'Your brokerage details and limits.'],
}
const readOnlyPages = ['/broker/properties', '/broker/touchpoints']
const publicRoutes = ['/broker/login', '/broker/invitation', '/broker/signup', '/broker/signup/verify']

async function pendingOperations(bid: string) {
  const pending: Operation[] = []
  for (let offset = 0; ; offset += 50) {
    const { items } = await brokerAPI.operations(bid, offset)
    pending.push(...items.filter(item => item.state === 'pending'))
    if (items.length < 50) return pending
  }
}

type Workspace = {
  membership: Membership
  billing: BrokerageBilling | null
  billingRequest: KeyedRequest<BrokerageBilling>
  overviewRequest: KeyedRequest<Overview>
  canInvite: boolean
  pending: Operation[]
}

const Context = createContext<Workspace | null>(null)
export function useBrokerWorkspace() {
  const context = useContext(Context)
  if (!context) throw new Error('Brokerage workspace is unavailable')
  return context
}

export function BrokerArea({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  return publicRoutes.includes(pathname) ? children : <BrokerAccess pathname={pathname}>{children}</BrokerAccess>
}

function BrokerAccess({ pathname, children }: { pathname: string; children: ReactNode }) {
  const router = useRouter()
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  useEffect(() => {
    const timer = window.setTimeout(() => setSignedIn(isAuthenticated()), 0)
    return () => window.clearTimeout(timer)
  }, [])
  const request = useKeyedRequest(signedIn ? 'broker-access' : null, brokerAPI.me)
  const denied = Boolean((request.data && !request.data.membership?.can_manage) ||
    (request.error instanceof ApiError && [403, 404].includes(request.error.status)))
  const { refresh } = request
  useEffect(() => {
    if (signedIn === false) router.replace(`/broker/login?next=${encodeURIComponent(pathname + window.location.search)}`)
    else if (denied) router.replace('/broker/login?access=denied')
  }, [denied, pathname, router, signedIn])
  useEffect(() => {
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  if (denied || signedIn === false) return <BrokerLoadingFrame pathname={pathname} label="Opening brokerage login…" />
  if (request.error) return <main className={s.main}><div className={s.error} role="alert">Could not check brokerage access. <button className={s.button} onClick={request.retry}>Try again</button></div></main>
  const membership = request.data?.membership
  if (!membership?.can_manage) return <BrokerLoadingFrame pathname={pathname} label="Checking brokerage access…" />
  return <BrokerShell key={membership.brokerage_id} membership={membership} pathname={pathname}>{children}</BrokerShell>
}

function pageFor(pathname: string) {
  const tab = navigation.find(([, href]) => pathname === href || (href !== '/broker' && pathname.startsWith(`${href}/`)))
  // Record pages (an agent, a home) draw their own heading once they know its name.
  const [title, subtitle] = headings[pathname] ?? []
  return { tab, title, subtitle }
}

/** The brokerage frame while access is checked: the real menu and title, and the page's own skeleton. */
function BrokerLoadingFrame({ pathname, label }: { pathname: string; label: string }) {
  const { tab, title, subtitle } = pageFor(pathname)
  return <div className={s.shell} data-loading-frame>
    <p role="status" className="sr-only">{label}</p>
    <aside className={s.sidebar}>
      <Link href="/broker" className={s.logo} aria-label="Viano brokerage overview"><Image src="/Logo.svg" alt="Viano" width={124} height={42} /></Link>
      <p className={s.portal}>BROKER PORTAL</p>
      <nav className={s.nav} aria-label="Brokerage navigation">{navigation.map(([name, href, Icon]) =>
        <Link key={href} href={href} aria-current={tab?.[1] === href ? 'page' : undefined}><Icon size={18} aria-hidden /><span>{name}</span></Link>)}</nav>
      <div className={s.sidebarBottom} aria-hidden="true"><div className={s.user}><span className={s.avatar} /><Skeleton className="h-3 w-24 bg-white/10" /></div><p className={s.signOut}><LogOut size={18} aria-hidden /><span>Log out</span></p></div>
    </aside>
    <div className={s.mobileBar}>
      <Link href="/broker" aria-label="Viano brokerage overview"><Image src="/Logo.svg" alt="Viano" width={105} height={36} /></Link>
      <span className={s.mobileChip}>Brokerage</span>
      <button className={s.iconButton} type="button" aria-label="Open brokerage navigation" disabled><Menu size={22} aria-hidden /></button>
    </div>
    <div className={s.column}>
      <main className={s.main}>{title && <PageHeading title={title} subtitle={subtitle} />}<BrokerPageSkeleton pathname={pathname} /></main>
    </div>
  </div>
}

function BrokerShell({ membership, pathname, children }: { membership: Membership; pathname: string; children: ReactNode }) {
  const router = useRouter()
  const bid = membership.brokerage_id
  const billingRequest = useKeyedRequest(bid, () => brokerAPI.billing(bid))
  const invite = pathname === '/broker' || pathname === '/broker/agents'
  const overviewRequest = useKeyedRequest(invite || ['/broker/plans', '/broker/settings'].includes(pathname) ? bid : null, async () => {
    const overview = await brokerAPI.overview(bid)
    const counts = [overview.seats_reserved, overview.seat_limit, overview.allocated_properties, overview.property_limit,
      overview.active_properties, overview.pending_properties, overview.stored_properties,
      overview.clients, overview.active_agents, overview.pending_invitations, overview.due_count, overview.overdue_count]
    if (counts.some(value => !Number.isFinite(value) || value < 0) || !Array.isArray(overview.check_ins)) throw new Error('Invalid brokerage counts')
    return overview
  })
  const operationsRequest = useKeyedRequest(bid, () => pendingOperations(bid))
  const { data: user } = useCurrentUser()
  const [openAt, setOpenAt] = useState('')
  const { refresh: refreshBilling } = billingRequest
  const { refresh: refreshOverview } = overviewRequest
  const { refresh: refreshOperations } = operationsRequest
  useEffect(() => {
    function refreshPlan() { refreshBilling(); refreshOverview() }
    window.addEventListener('viano:billing-changed', refreshPlan)
    window.addEventListener('viano:broker-operations-changed', refreshOperations)
    const timer = window.setInterval(refreshOperations, 30_000)
    return () => {
      window.removeEventListener('viano:billing-changed', refreshPlan)
      window.removeEventListener('viano:broker-operations-changed', refreshOperations)
      window.clearInterval(timer)
    }
  }, [refreshBilling, refreshOverview, refreshOperations])

  const billing = billingRequest.data
  const pending = operationsRequest.data ?? []
  const subscription = billing?.subscription
  const active = !!subscription?.active
  const canInvite = active && Number(overviewRequest.data?.seat_limit) > 0
  const testPlan = active && subscription.mode === 'test'
  const plan = billing?.plans.find(item => item.slug === subscription?.plan)
  const end = subscription?.current_period_end ? brokerageDate(subscription.current_period_end) : ''
  const name = user ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() : ''
  const role = membership.role === 'broker' ? 'Broker' : 'Agent'
  const { tab, title, subtitle } = pageFor(pathname)
  const close = () => setOpenAt('')

  function signOut() {
    clearAuth()
    router.replace('/broker/login')
  }

  function sidebarContent() {
    return <>
      <nav className={s.nav} aria-label="Brokerage navigation">
        {navigation.map(([label, href, Icon]) => <Link key={href} href={href} aria-current={tab?.[1] === href ? 'page' : undefined} onClick={close}>
          <Icon size={18} aria-hidden /><span>{label}</span>
          {href === '/broker/activity' && pending.length > 0 && <span className={s.badge} aria-label={`${pending.length} pending operations`}>{pending.length}</span>}
        </Link>)}
      </nav>
      <div className={s.sidebarBottom}>
        {billing && (!active || testPlan) && <div className={s.testBox}>
          {active ? <>{testPlan && <strong>Test plan — no payment</strong>}<p>{plan?.name ?? subscription?.plan ?? 'Brokerage plan'}</p>{end && <p>Ends {end}</p>}</>
            : <><strong>No plan yet</strong><p><Link href="/broker/plans" className="underline" onClick={close}>Choose plan</Link></p></>}
        </div>}
        <div className={s.user}><span className={s.avatar}>{name ? brokerageInitials(name) : <Users size={16} aria-hidden />}</span>
          <div className={s.sidebarText}><strong>{name || role}</strong><small title={membership.name}>{membership.name}</small></div></div>
        <div className={s.signOutRow}><button className={s.signOut} type="button" onClick={signOut}>
          <LogOut size={18} aria-hidden /><span>Log out</span>
        </button><ThemeToggle variant="dark" /></div>
      </div>
    </>
  }

  return <Context.Provider value={{ membership, billing, billingRequest, overviewRequest, canInvite, pending }}>
    <div className={s.shell}>
      <aside className={s.sidebar}><Link href="/broker" className={s.logo} aria-label="Viano brokerage overview"><Image src="/Logo.svg" alt="Viano" width={124} height={42} /></Link><p className={s.portal}>BROKER PORTAL</p>{sidebarContent()}</aside>
      <div className={s.mobileBar}>
        <Link href="/broker" aria-label="Viano brokerage overview"><Image src="/Logo.svg" alt="Viano" width={105} height={36} /></Link>
        <span className={s.mobileChip}>Brokerage</span>
        <button className={s.iconButton} type="button" aria-label="Open brokerage navigation" aria-expanded={openAt === pathname} onClick={() => setOpenAt(pathname)}><Menu size={22} aria-hidden /></button>
      </div>
      {openAt === pathname && <BrokerDialog navigation title="Brokerage navigation" onClose={close}>{sidebarContent()}</BrokerDialog>}
      <div className={s.column}>
        <main className={s.main}>
          {title && <PageHeading title={title} subtitle={subtitle}>
            {testPlan && <span className={`${s.chip} ${s.amber}`}>Test plan — no payment</span>}
            {readOnlyPages.includes(pathname) && <ReadOnlyBadge />}
            {invite && (canInvite ? <Link href="/broker/agents?invite=1" className={`${s.button} ${s.primary}`}>Invite agent</Link> : <span title="Choose a plan first"><button className={`${s.button} ${s.primary}`} disabled aria-label="Invite agent" aria-describedby="broker-invite-disabled">Invite agent</button><span id="broker-invite-disabled" className="sr-only">Choose a plan first</span></span>)}
          </PageHeading>}
          {children}
        </main>
      </div>
    </div>
  </Context.Provider>
}
