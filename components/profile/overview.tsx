"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangle, ChevronRight, X } from "lucide-react"
import { parsePhoneNumberFromString } from "libphonenumber-js"
import { useBillingStatus, fetchUserProperties, fetchUserProcesses } from "@/lib/dashboard-data"
import { clearAuth, type PropertyResponse, type ProcessSummaryResponse } from "@/lib/api"
import { messagesPausedNotice, usedProperties } from "@/lib/property-quota"
import { initials } from "@/lib/properties-view"
import { TOP_PLAN } from "@/components/billing/use-plan-upgrade"
import { useSmsConsent } from "@/common/sms-consent/sms-consent-provider"
import { useTheme } from "@/common/theme/theme-provider"
import { Skeleton } from "@/components/ui/skeleton"
import "./profile.css"

type Profile = { name: string; role: string; email: string; phone: string; emailVerified: boolean; phoneVerified: boolean }
type Props = { profile: Profile; loading: boolean; error: string | null; retry: () => void; edit: () => void; verify: (type: 'email' | 'phone') => void; upgrade: () => void; billing: () => void; billingBusy: boolean }
const active = new Set(['started', 'downloading', 'generating_messages', 'storing_messages', 'in_progress', 'processing', 'paused'])
const chip = (status: string) => status === 'completed' || status === 'active' ? 'green' : status === 'failed' || status === 'past_due' ? 'red' : active.has(status) ? 'amber' : 'gray'
function Loading() { return <div aria-busy="true" aria-label="Loading card" className="space-y-4"><Skeleton className="h-6 w-2/3" /><Skeleton className="h-12 w-full" /><Skeleton className="h-4 w-1/2" /></div> }
function Failure({ retry, children }: { retry: () => void; children: ReactNode }) { return <div role="status"><p>{children}</p><button className="pf-button" onClick={retry}>Retry</button></div> }
function Badge({ status, children }: { status: string; children: ReactNode }) { return <span className={`pf-chip pf-${chip(status)}`}>{children}</span> }

export function ProfileOverview({ profile, loading, error, retry, edit, verify, upgrade, billing: openBilling, billingBusy }: Props) {
  const billing = useBillingStatus()
  const refreshBilling = billing.refresh
  const b = billing.data
  const sms = useSmsConsent()
  const router = useRouter()
  const { theme, toggleTheme } = useTheme()
  const [activity, setActivity] = useState<{ properties: PropertyResponse[]; processes: ProcessSummaryResponse[] } | null>(null)
  const [activityError, setActivityError] = useState(false)
  const [activityLoading, setActivityLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  const [history, setHistory] = useState(false)
  const historyDialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let live = true
    const load = async (initial = false) => {
      if (initial) setActivityLoading(true)
      try {
        const [properties, processes] = await Promise.all([fetchUserProperties(), fetchUserProcesses()])
        if (live) { setActivity({ properties, processes }); setActivityError(false) }
      } catch { if (live) setActivityError(true) }
      finally { if (live) setActivityLoading(false) }
    }
    void load(true)
    const timer = setInterval(() => void load(), 30000)
    return () => { live = false; clearInterval(timer) }
  }, [revision])
  useEffect(() => {
    const refresh = () => void refreshBilling()
    window.addEventListener('viano:billing-changed', refresh)
    return () => window.removeEventListener('viano:billing-changed', refresh)
  }, [refreshBilling])
  useEffect(() => {
    if (b && window.location.hash === '#billing') document.getElementById('billing')?.scrollIntoView()
  }, [b])
  useEffect(() => {
    if (history) historyDialog.current?.showModal()
    else historyDialog.current?.close()
  }, [history])
  const phone = parsePhoneNumberFromString(profile.phone, 'US')
  const formattedPhone = phone ? phone.countryCallingCode === '1' ? phone.formatNational() : phone.formatInternational() : profile.phone
  const paused = messagesPausedNotice(b)
  const brokerage = b?.funding_source === 'brokerage'
  const used = b ? usedProperties(b) : 0
  const limit = b?.property_limit ?? 0
  const percent = limit > 0 ? Math.min(100, used / limit * 100) : 100
  const latest = new Map<string, ProcessSummaryResponse>()
  const sorted = [...(activity?.processes ?? [])].sort((a, b) => (Date.parse(b.process_start || '') || 0) - (Date.parse(a.process_start || '') || 0))
  sorted.forEach(p => { if (!latest.has(p.property_id)) latest.set(p.property_id, p) })
  const counts = { Completed: 0, Pending: 0, Processing: 0 }
  activity?.properties.forEach(p => {
    const status = latest.get(p.property_id)?.status.toLowerCase() || 'pending'
    if (status === 'completed') counts.Completed++
    else if (status === 'pending') counts.Pending++
    else if (active.has(status)) counts.Processing++
  })
  const contact = <div className="pf-contact">{(['email', 'phone'] as const).map(kind => {
    const value = kind === 'email' ? profile.email : formattedPhone
    if (!value) return null
    const verified = kind === 'email' ? profile.emailVerified : profile.phoneVerified
    return <div key={kind}><p className="pf-label">{kind}</p><p className="pf-contact-value">{value}</p>{verified ? <Badge status="active">Verified</Badge> : <button className="pf-link" onClick={() => verify(kind)}>Verify {kind}</button>}</div>
  })}</div>
  const activityList = (all = false) => activityLoading ? <Loading /> : activityError ? <Failure retry={() => setRevision(v => v + 1)}>Unable to load activity.</Failure> : !sorted.length ? <p className="pf-muted">No activity yet.</p> : <ul className="pf-activity">{(all ? sorted : sorted.slice(0, 3)).map(item => {
    const property = activity?.properties.find(p => p.property_id === item.property_id)
    const status = item.status.toLowerCase()
    const label = active.has(status) ? 'Processing' : status.charAt(0).toUpperCase() + status.slice(1)
    return <li key={item.process_id}><span className="pf-mini-avatar">{initials(property?.client_name || property?.property_name || '')}</span><div><Link href={`/manage-properties/${item.property_id}`} className="pf-event">{property?.client_name || property?.property_name}{property?.client_name || property?.property_name ? ' · ' : ''}Property processing</Link>{item.process_start && <p className="pf-date">{new Date(item.process_start).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</p>}</div><Badge status={status}>{label}</Badge></li>
  })}</ul>
  const row = (label: string, action: () => void, extra?: ReactNode, danger = false) => <button className={`pf-row ${danger ? 'pf-danger' : ''}`} onClick={action}><span>{label}</span>{extra}<ChevronRight size={17} aria-hidden="true" /></button>
  const accountRows = <>{row('Notification settings', () => { document.getElementById('text-alerts')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); document.getElementById('profile-sms')?.focus() })}{row('Change password', () => router.push('/forgot-password'))}{row('Log out', () => { clearAuth(); router.push('/login') }, undefined, true)}</>
  return <div className="pf-page">
    {paused && <div className="pf-banner" role="alert"><AlertTriangle size={22} aria-hidden="true" /><p><strong>{paused.count}</strong> scheduled {paused.count === 1 ? 'message is' : 'messages are'} paused because of your billing status. They&apos;ll resume automatically once billing is fixed.</p><button className="pf-button pf-primary" disabled={billingBusy} onClick={paused.action === 'subscribe' ? upgrade : openBilling}>Fix billing</button></div>}
    <div className="pf-columns"><div className="pf-left">
      <section className="pf-card pf-identity" aria-label="Identity">{loading ? <Loading /> : error ? <Failure retry={retry}>{error}</Failure> : <><div className="pf-person"><span className="pf-avatar">{initials(profile.name)}</span><div><h2>{profile.name}</h2>{profile.role && <p className="pf-muted">{profile.role}</p>}</div><button className="pf-button pf-edit" onClick={edit}>Edit profile</button></div><div className="pf-desktop">{contact}</div></>}</section>
      <section className="pf-card pf-mobile" aria-label="Contact">{loading ? <Loading /> : error ? <Failure retry={retry}>{error}</Failure> : contact}</section>
      <section className="pf-card" id="text-alerts" aria-labelledby="text-alerts-title">{loading || sms.loading ? <Loading /> : error ? <Failure retry={retry}>{error}</Failure> : <><div className="pf-alert-heading"><div><h2 id="text-alerts-title">Text alerts</h2><p className="pf-muted"><span className="pf-desktop-inline">Get a text when a client needs attention. </span>Currently {sms.consent ? 'on' : 'off'}.</p></div><button id="profile-sms" role="switch" aria-labelledby="text-alerts-title" aria-checked={sms.consent} disabled={!profile.phoneVerified || sms.saving} className={`pf-switch ${sms.consent ? 'pf-switch-on' : ''}`} onClick={() => void sms.toggleConsent()}><span /></button></div>{!profile.phoneVerified && <p className="pf-muted"><button className="pf-link" onClick={() => verify('phone')}>Verify your phone</button> to turn on text alerts.</p>}<p className="pf-consent">By turning this on you agree to receive automated property-alert texts from Viano{formattedPhone ? ` at ${formattedPhone}` : ''}. Consent is not a condition of any purchase. Message frequency varies.</p></>}{sms.error && <div role="alert" className="pf-toast">{sms.error}</div>}</section>
      <section className="pf-card pf-desktop" aria-label="Recent activity"><div className="pf-card-heading"><h2>Recent activity</h2><button className="pf-link" onClick={() => setHistory(true)}>View all</button></div>{activityList()}</section>
    </div><div className="pf-right">
      <section id="billing" className="pf-card" aria-label="Your plan">{billing.isLoading ? <Loading /> : billing.error || !b ? <Failure retry={() => void billing.refresh()}>Unable to load your plan.</Failure> : <><div className="pf-card-heading"><p className="pf-label">Your plan</p>{!brokerage && (b.status || b.subscription?.status) && <Badge status={b.status || b.subscription!.status}>{(b.status || b.subscription!.status).replaceAll('_', ' ').replace(/^./, c => c.toUpperCase())}</Badge>}</div><h2 className="pf-plan-name">{brokerage ? 'Brokerage plan · $0' : b.plan_name}{!brokerage && b.monthly_cost != null && <span className="pf-mobile-inline"> &middot; ${b.monthly_cost}/mo</span>}</h2>{brokerage ? b.brokerage_name && <p className="pf-muted">Funded by {b.brokerage_name}</p> : b.monthly_cost != null && <p className="pf-price pf-desktop">${b.monthly_cost} <span>/ month</span></p>}<div className="pf-usage"><p>{brokerage ? `${used} of ${limit} properties` : `Properties ${used} of ${limit}`}</p><div role="progressbar" aria-label="Property allocation" aria-valuenow={used} aria-valuemin={0} aria-valuemax={Math.max(limit, used)} className="pf-track"><span className={percent >= 100 ? 'pf-full' : percent >= 90 ? 'pf-near' : ''} style={{ width: `${percent}%` }} /></div><p className="pf-muted">{Math.max(0, limit - used)} slots left</p></div>{brokerage && <p className="pf-muted">Need more? Ask your broker.</p>}{brokerage && b.has_subscription && <div className="pf-note">Review your personal plan. You still pay for {b.subscription?.plan_name || 'a personal plan'}{b.subscription?.monthly_cost != null ? ` ($${b.subscription.monthly_cost}/month)` : ''}. It isn&apos;t cancelled automatically now that your brokerage pays. <button className="pf-link" onClick={openBilling}>Manage it</button></div>}<div className="pf-actions">{!brokerage && b.plan !== TOP_PLAN && <button className="pf-button pf-primary" onClick={upgrade}>Upgrade<span className="pf-desktop-inline"> plan</span></button>}<button className="pf-button" onClick={openBilling} disabled={billingBusy}>{billingBusy ? 'Opening…' : 'Billing'}</button></div></>}</section>
      <section className="pf-card pf-desktop" aria-label="Property processing"><p className="pf-label">Property processing</p>{activityLoading ? <Loading /> : activityError ? <Failure retry={() => setRevision(v => v + 1)}>Unable to load processing counts.</Failure> : <div className="pf-tiles">{Object.entries(counts).map(([label, count]) => <div className={`pf-tile ${label === 'Completed' ? 'pf-green' : label === 'Processing' && count > 0 ? 'pf-amber' : 'pf-gray'}`} key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>}</section>
      <section className="pf-card pf-account pf-desktop" aria-label="Account"><p className="pf-label">Account</p>{accountRows}</section>
      <section className="pf-card pf-account pf-mobile" aria-label="Profile links">{row('Recent activity', () => setHistory(true))}{row('Shield', () => router.push('/shield'), <span className="pf-beta">BETA</span>)}{row('Contractors', upgrade, <span className="pf-chip pf-gray">PRO</span>)}{accountRows}{row(theme === 'dark' ? 'Light mode' : 'Dark mode', toggleTheme)}</section>
    </div></div>
    <dialog ref={historyDialog} className="pf-card pf-history" aria-label="Recent activity" onCancel={() => setHistory(false)} onClick={e => { if (e.target === e.currentTarget) { const rect = e.currentTarget.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) setHistory(false) } }}><div className="pf-card-heading"><h2>Recent activity</h2><button className="pf-button" onClick={() => setHistory(false)} aria-label="Close recent activity"><X size={18} /></button></div>{history && activityList(true)}</dialog>
  </div>
}
