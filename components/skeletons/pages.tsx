import type { ReactNode } from "react"
import { AlertsTable } from "@/components/touchpoints/alerts-table"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardSkeleton } from "./dashboard"
import { ContactedSkeleton, MessagesSkeleton, ReconnectionsSkeleton } from "./messages"

/**
 * One loading layout per signed-in page, shown until the page itself can render (its own cards then
 * load one by one). Sizes follow each page's stylesheet; Tailwind only, because a page's stylesheet
 * isn't loaded yet at this point.
 */

const times = (count: number, item: (index: number) => ReactNode) => Array.from({ length: count }, (_, index) => item(index))
const page = "flex flex-col font-manrope text-ink"
const card = "min-w-0 rounded-[20px] border border-surface-border bg-surface md:rounded-[24px]"

/** A stack of text-like bars. */
export function LinesSkeleton({ label, rows = 3 }: { label: string; rows?: number }) {
  return <div role="status" aria-label={label} className="space-y-3">{times(rows, i => <Skeleton key={i} className={`h-4 ${i % 3 === 0 ? "w-2/3" : i % 3 === 1 ? "w-full" : "w-1/2"}`} />)}</div>
}

function PersonRow({ button = false }: { button?: boolean }) {
  return <div className="flex items-center gap-3 px-2 py-3">
    <Skeleton className="h-10 w-10 flex-none rounded-full" />
    <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/5" /><Skeleton className="h-3 w-4/5" /></div>
    {button && <Skeleton className="h-9 w-24 rounded-xl" />}
  </div>
}

/** The client list's rows. */
export function PersonRowsSkeleton({ label, rows = 8 }: { label: string; rows?: number }) {
  return <div role="status" aria-label={label}>{times(rows, i => <PersonRow key={i} />)}</div>
}

export function PropertyDetailSkeleton() {
  return <div role="status" aria-label="Loading property detail"><PropertyDetail /></div>
}

function PropertyDetail() {
  return <>
    <div className="flex flex-wrap items-center gap-4 pb-5 md:border-b md:border-surface-border md:p-6">
      <Skeleton className="h-14 w-14 flex-none rounded-full" />
      <div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-6 w-48 max-w-full" /><Skeleton className="h-4 w-64 max-w-full" /></div>
      <Skeleton className="h-11 w-36 rounded-xl max-md:w-full" />
    </div>
    <div className="grid grid-cols-2 gap-4 rounded-[20px] border border-surface-border bg-surface p-4 md:flex md:rounded-none md:border-0 md:border-b md:p-6">
      {times(4, i => <div key={i} className="flex-1 space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-5 w-24" /></div>)}
    </div>
    <div className="space-y-4 py-5 md:p-6"><Skeleton className="h-10 w-full max-w-md rounded-xl" /><Skeleton className="h-36 w-full rounded-2xl" /><Skeleton className="h-36 w-full rounded-2xl" /></div>
  </>
}

/** Manage Properties: filters, the client list, and (wide screens) the selected home. */
export function PropertiesSkeleton({ detail = false }: { detail?: boolean }) {
  if (detail) return <div className={`${page} h-full px-4 py-5 md:p-6`}>
    <div className="mx-auto w-full max-w-[1200px] md:h-full md:overflow-hidden md:rounded-[24px] md:border md:border-surface-border md:bg-surface"><PropertyDetail /></div>
  </div>
  return <div className={`${page} h-full gap-4 px-4 py-5 md:gap-5 md:p-6`}>
    <h2 className="text-2xl font-extrabold md:hidden">Properties</h2>
    <Skeleton className="h-11 w-full flex-none rounded-xl md:hidden" />
    <div className="flex flex-none gap-2 overflow-hidden">{times(4, i => <Skeleton key={i} className="h-11 w-28 flex-none rounded-full md:h-10 md:rounded-xl" />)}
      <Skeleton className="ml-auto hidden h-10 w-28 rounded-xl md:block" /><Skeleton className="hidden h-10 w-36 rounded-xl md:block" /></div>
    <div className="flex min-h-0 flex-1 gap-5">
      <div className={`${card} flex-[1_1_340px] overflow-hidden p-4 min-[1100px]:max-w-[420px]`}>
        <Skeleton className="mb-3 hidden h-11 w-full rounded-xl md:block" />{times(8, i => <PersonRow key={i} />)}
      </div>
      <div className={`${card} hidden flex-[2_1_520px] overflow-hidden min-[1100px]:block`}><PropertyDetail /></div>
    </div>
  </div>
}

export function AddPropertySkeleton() {
  return <div className={`${page} gap-6 px-4 py-5 md:px-8 md:pb-10 md:pt-7`}>
    <div className="flex items-center gap-4"><Skeleton className="h-7 w-full rounded-full md:w-[480px]" /><Skeleton className="ml-auto hidden h-3 w-40 md:block" /></div>
    <div>
      <h2 className="mb-4 text-[17px] font-extrabold">How do you want to add this property?</h2>
      <div className="grid gap-2.5 min-[900px]:grid-cols-3 min-[900px]:gap-4">{times(3, i => <div key={i} className="space-y-3 rounded-[20px] border border-surface-border bg-surface p-5"><Skeleton className="h-11 w-11 rounded-xl" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-full" /></div>)}</div>
    </div>
    <div className={`${card} space-y-6 p-5 md:p-7`}><Skeleton className="h-3 w-24" /><div className="grid max-w-[470px] grid-cols-2 gap-3"><Skeleton className="h-11 rounded-xl" /><Skeleton className="h-11 rounded-xl" /></div><Skeleton className="h-44 w-full rounded-2xl" /></div>
  </div>
}

/** Wins, interests and the new report: three stacked sections. */
export function EditPropertySkeleton() {
  return <div role="status" aria-label="Loading property details" className={`${page} gap-5 px-4 py-5 md:px-14 md:py-8`}>
    <Skeleton className="h-5 w-64 max-w-full" />
    {["Improvements before closing", "Client interests", "New inspection report"].map(title => <div key={title} className={`${card} space-y-4 p-5 md:p-6`}>
      <h2 className="text-lg font-semibold">{title}</h2><Skeleton className="h-4 w-2/3" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{times(6, i => <Skeleton key={i} className="h-[52px] rounded-xl" />)}</div>
    </div>)}
  </div>
}

function ContractorsSkeleton() {
  const panel = "min-w-0 rounded-[20px] border border-surface-border bg-surface p-4 xl:p-3"
  return <div className="p-4 font-manrope text-ink">
    <h1 className="mb-4 text-2xl font-extrabold md:hidden">Contractors</h1>
    <div className="grid items-start gap-3 md:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[clamp(352px,25vw,396px)_minmax(0,1fr)_clamp(256px,22vw,340px)]">
      <div className="min-w-0 space-y-2.5 md:space-y-4">
        <div className={`${panel} space-y-3`}><h2 className="font-extrabold max-md:sr-only">1. Choose a client</h2><div className="flex gap-2"><Skeleton className="h-11 w-24 rounded-xl" /><Skeleton className="h-11 w-32 rounded-xl" /></div><Skeleton className="h-10 rounded-xl" /></div>
        <div className={`${panel} space-y-3`}><h2 className="font-extrabold max-md:sr-only">2. What does the client need?</h2><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-11 rounded-xl" /></div>
      </div>
      <div className={`${panel} flex gap-3`}><Skeleton className="h-10 w-10 flex-none rounded-xl" /><div className="flex-1 space-y-2"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-4 w-3/4" /></div></div>
      <div className={`${panel} hidden space-y-4 md:col-span-full md:block xl:col-auto`}><h2 className="text-lg font-extrabold">Ready-to-send list</h2><Skeleton className="h-4 w-4/5" /><Skeleton className="h-11 rounded-xl" /></div>
    </div>
  </div>
}

function ShieldSkeleton() {
  return <div className="flex min-h-full items-center justify-center p-4"><div className={`${card} flex w-full max-w-[560px] flex-col items-center gap-4 p-8`}>
    <Skeleton className="h-16 w-16 rounded-2xl" /><Skeleton className="h-7 w-64 max-w-full" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /><div className="flex gap-3"><Skeleton className="h-11 w-40 rounded-xl" /><Skeleton className="h-11 w-36 rounded-xl" /></div>
  </div></div>
}

export function IdentityCardSkeleton() {
  return <div aria-busy="true" aria-label="Loading identity" className="space-y-6">
    <div className="flex items-center gap-5"><Skeleton className="h-24 w-24 flex-none rounded-full max-md:h-14 max-md:w-14" /><div className="flex-1 space-y-2"><Skeleton className="h-7 w-1/2" /><Skeleton className="h-4 w-1/4" /></div><Skeleton className="hidden h-11 w-28 rounded-xl md:block" /></div>
    <div className="hidden space-y-4 md:block">{times(2, i => <Skeleton key={i} className="h-10 w-full" />)}</div>
  </div>
}

export function TextAlertsSkeleton() {
  return <div aria-busy="true" aria-label="Loading text alerts" className="space-y-3">
    <div className="flex items-center justify-between gap-4"><div className="flex-1 space-y-2"><h2>Text alerts</h2><Skeleton className="h-4 w-3/4" /></div><Skeleton className="h-[30px] w-[52px] rounded-full" /></div><Skeleton className="h-10 w-full" />
  </div>
}

export function ActivityRowsSkeleton({ rows = 4 }: { rows?: number }) {
  return <div aria-busy="true" aria-label="Loading recent activity" className="divide-y divide-surface-border">
    {times(rows, i => <div key={i} className="flex items-center gap-3 py-4"><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/4" /></div><Skeleton className="h-6 w-20 rounded-full" /></div>)}
  </div>
}

export function PlanCardSkeleton() {
  return <div aria-busy="true" aria-label="Loading your plan" className="space-y-4">
    <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">Your plan</p><Skeleton className="h-7 w-1/2" /><Skeleton className="h-2 w-full" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-11 w-full rounded-xl" />
  </div>
}

export function ProcessingTilesSkeleton() {
  return <div aria-busy="true" aria-label="Loading processing counts" className="mt-4 grid grid-cols-3 gap-3">{times(3, i => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
}

function ProfileSkeleton() {
  const pf = `${card} p-5 md:px-7 md:py-6 [&_h2]:text-[17px] [&_h2]:font-extrabold`
  return <div className={`${page} p-4 md:px-8 md:pb-10 md:pt-7`}>
    <div className="flex flex-wrap items-start gap-3.5 md:gap-6">
      <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-3.5 max-md:flex-[1_1_100%] md:gap-6">
        <div className={pf}><IdentityCardSkeleton /></div>
        <div className={`${pf} md:hidden`}><LinesSkeleton label="Loading contact" /></div>
        <div className={pf}><TextAlertsSkeleton /></div>
        <div className={`${pf} hidden md:block`}><h2>Recent activity</h2><ActivityRowsSkeleton /></div>
      </div>
      <div className="flex min-w-0 flex-[2_1_320px] flex-col gap-3.5 max-md:flex-[1_1_100%] md:gap-6">
        <div className={pf}><PlanCardSkeleton /></div>
        <div className={`${pf} hidden md:block`}><p className="text-xs font-bold uppercase tracking-wide text-ink-muted">Property processing</p><ProcessingTilesSkeleton /></div>
        <div className={`${pf} space-y-4`}>{times(3, i => <Skeleton key={i} className="h-8 w-full" />)}</div>
      </div>
    </div>
  </div>
}

/** One card per home: its client, then the flagged systems. */
export function AttentionCardsSkeleton() {
  return <div role="status" aria-label="Loading properties" className="flex flex-col gap-[18px]">{times(3, i => <div key={i} className={`${card} p-4 md:px-6`}>
    <PersonRow button />
    {times(2, row => <div key={row} className="flex items-center gap-4 border-t border-surface-border px-2 py-4"><Skeleton className="h-6 w-28 rounded-full" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 w-24" /></div>)}
  </div>)}</div>
}

export function AttentionSkeleton() {
  return <div className={`${page} gap-4 px-4 py-4 md:gap-[18px] md:px-8 md:pb-10 md:pt-6`}>
    <div className="flex gap-2 overflow-hidden">{times(4, i => <Skeleton key={i} className="h-11 w-28 flex-none rounded-full" />)}<Skeleton className="ml-auto hidden h-11 w-40 rounded-xl md:block" /></div>
    <Skeleton className="h-14 w-full rounded-2xl" />
    <AttentionCardsSkeleton />
  </div>
}

/** The two totals, the tip, and the ranked homes. */
export function AppreciatingCardsSkeleton() {
  return <div role="status" aria-label="Loading top appreciating properties" aria-busy="true" className="flex flex-col gap-4 md:gap-5">
    <div className="grid grid-cols-2 gap-3 md:flex md:gap-5">
      {["Gaining value", "Total estimated gain"].map(label => <div key={label} className={`${card} flex-1 space-y-3 p-3.5 md:px-6 md:py-5`}><p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted">{label}</p><Skeleton className="h-8 w-24" /></div>)}
      <div className={`${card} col-span-2 flex items-center gap-3 p-5 md:flex-[2]`}><Skeleton className="h-6 w-6 flex-none rounded-full" /><Skeleton className="h-4 w-3/4" /></div>
    </div>
    <div className={`${card} divide-y divide-surface-border px-4 md:px-6`}>{times(6, i => <PersonRow key={i} button />)}</div>
  </div>
}

function AlertsSkeleton() {
  return <div className="font-manrope text-ink">
    <Skeleton className="mb-6 h-5 w-24 rounded-full" />
    <div className="rounded-2xl border border-gray-100 bg-white p-2 dark:border-white/10 dark:bg-[#1a1a1a] lg:p-3"><AlertsTable alerts={[]} isLoading onOpen={() => {}} /></div>
  </div>
}

/** The touchpoint table (cards on phones). */
export function TouchpointsSkeleton() {
  return (
    <>
      {/* Desktop Table Skeleton */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100 dark:border-white/10">
              {[
                { label: "Property", align: "pl-3" },
                { label: "Touchpoint", align: "" },
                { label: "Priority", align: "" },
                { label: "Viano Year", align: "" },
                { label: "Scheduled", align: "pr-3" },
              ].map((col) => (
                <th
                  key={col.label}
                  className={`text-left text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-semibold pb-3 pt-2 ${col.align}`}
                  style={{ fontFamily: "Manrope, sans-serif" }}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 6 }).map((_, i) => (
              <tr key={i} className="border-b border-gray-50 dark:border-white/10 last:border-0">
                <td className="py-[10px] pl-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-[52px] h-[52px] flex-shrink-0 rounded-xl" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-[140px]" />
                      <Skeleton className="h-3 w-[90px]" />
                    </div>
                  </div>
                </td>
                <td className="py-[10px]">
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-[110px]" />
                    <Skeleton className="h-3 w-[70px]" />
                  </div>
                </td>
                <td className="py-[10px]">
                  <Skeleton className="h-6 w-[56px] rounded-lg" />
                </td>
                <td className="py-[10px]">
                  <Skeleton className="h-6 w-[60px] rounded-lg" />
                </td>
                <td className="py-[10px] pr-3">
                  <Skeleton className="h-3.5 w-[90px]" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards Skeleton */}
      <div className="md:hidden space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="p-4 rounded-2xl border border-gray-100 dark:border-white/10 bg-white dark:bg-[#1a1a1a]">
            <div className="flex items-start gap-3">
              <Skeleton className="w-12 h-12 flex-shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Skeleton className="h-5 w-[48px] rounded-md" />
              <Skeleton className="h-5 w-[60px] rounded-md" />
              <Skeleton className="h-3 w-[70px]" />
            </div>
            <div className="mt-2 space-y-1.5">
              <Skeleton className="h-3.5 w-[120px]" />
              <Skeleton className="h-3 w-[80px]" />
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

export function PlanSummarySkeleton() {
  return <div className={`${card} flex flex-wrap items-center gap-6 p-[18px] md:px-7 md:py-6`}><div className="flex-1 space-y-3"><p className="text-xs font-bold uppercase tracking-wide text-ink-muted">Current plan</p><Skeleton className="h-7 w-48 max-w-full" /></div><div className="flex-1 space-y-3"><Skeleton className="h-4 w-40 max-w-full" /><Skeleton className="h-2 w-full" /></div><Skeleton className="h-11 w-36 rounded-xl" /></div>
}

export function PlanOptionsSkeleton() {
  return <div role="status" aria-label="Loading plans" className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">{times(4, i => <div key={i} className={`${card} space-y-4 p-[18px] md:px-7 md:py-6`}><Skeleton className="h-5 w-24" /><Skeleton className="h-9 w-32" />{times(4, line => <Skeleton key={line} className="h-4 w-full" />)}<Skeleton className="h-11 w-full rounded-xl" /></div>)}</div>
}

function BillingSkeleton() {
  return <div className={`${page} gap-5 p-4 md:gap-6 md:px-8 md:pb-12 md:pt-7`}>
    <PlanSummarySkeleton />
    <div><h2 className="text-xl font-extrabold">Choose your plan</h2><p className="mt-1 text-sm text-ink-muted">Pick the plan that fits your portfolio. Change anytime.</p></div>
    <PlanOptionsSkeleton />
  </div>
}

function contentFor(pathname: string): ReactNode {
  if (pathname === "/dashboard") return <DashboardSkeleton />
  if (pathname === "/messages/contacted") return <ContactedSkeleton />
  if (pathname === "/messages/celebrations") return <ReconnectionsSkeleton />
  if (pathname.startsWith("/messages")) return <MessagesSkeleton />
  if (pathname === "/manage-properties/add-properties") return <AddPropertySkeleton />
  if (/^\/manage-properties\/[^/]+\/edit$/.test(pathname)) return <EditPropertySkeleton />
  if (/^\/(manage-)?properties/.test(pathname)) return <PropertiesSkeleton detail={/properties\/[^/]+/.test(pathname)} />
  if (pathname === "/contractors") return <ContractorsSkeleton />
  if (pathname === "/shield") return <ShieldSkeleton />
  if (pathname === "/profile") return <ProfileSkeleton />
  if (pathname === "/requiring-action") return <AttentionSkeleton />
  if (pathname === "/top-appreciating-properties") return <div className={`${page} px-4 py-4 md:px-8 md:pb-10 md:pt-6`}><AppreciatingCardsSkeleton /></div>
  if (pathname === "/recent-alerts") return <AlertsSkeleton />
  if (pathname === "/upcoming-touchpoints") return <div className="font-manrope text-ink"><Skeleton className="h-5 w-24 rounded-full" /><Skeleton className="mb-6 mt-2 h-4 w-56" /><TouchpointsSkeleton /></div>
  if (pathname.startsWith("/billing")) return <BillingSkeleton />
  return null
}

export function PageSkeleton({ pathname }: { pathname: string }) {
  return <div aria-hidden="true" data-page-skeleton={pathname} className="h-full">{contentFor(pathname)}</div>
}
