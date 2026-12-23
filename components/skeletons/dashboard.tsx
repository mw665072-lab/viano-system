import { AlertCircle, TrendingUp } from "lucide-react"
import { DashCard, IconSquare, LoadingLabel, SectionLabel, Skeleton } from "@/components/dashboard/home/ui"

/** Loading layouts of the dashboard. The cards use the same pieces, so nothing moves when their data arrives. */

const rows = (count: number) => Array.from({ length: count }, (_, index) => index)

export function OutreachSkeleton() {
  return (
    <div aria-busy="true">
      <LoadingLabel>this week&apos;s outreach</LoadingLabel>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <SectionLabel className="text-primary-strong">Your outreach this week</SectionLabel>
          <Skeleton className="h-7 w-72 max-w-full" />
        </div>
        <Skeleton className="h-10 w-64 rounded-[12px]" />
      </div>
      <div className="mt-5 divide-y divide-surface-border rounded-2xl border border-surface-border">
        {rows(3).map(index => (
          <div key={index} className="flex items-center gap-4 px-4 py-4">
            <Skeleton className="h-12 w-[52px] rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-10 w-32 rounded-[12px]" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function OutreachMobileSkeleton() {
  return (
    <div aria-busy="true" className="p-4">
      <LoadingLabel>this week&apos;s outreach</LoadingLabel>
      <SectionLabel className="!text-[11px] text-primary-strong">Your outreach this week</SectionLabel>
      <Skeleton className="mt-2 h-6 w-48" />
      <Skeleton className="mt-3 h-2 w-full" />
      {rows(3).map(index => (
        <div key={index} className="mt-4 flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ActivePropertiesSkeleton() {
  return (
    <div aria-busy="true" className="mt-4 space-y-3">
      <LoadingLabel>active properties</LoadingLabel>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-2 w-full" />
      <Skeleton className="h-4 w-48" />
    </div>
  )
}

export function AttentionRowsSkeleton({ count = 4, mobile = false }: { count?: number; mobile?: boolean }) {
  return (
    <div aria-busy="true" className={`${mobile ? "mt-2" : "mt-4"} divide-y divide-surface-border`}>
      <LoadingLabel>homes that need attention</LoadingLabel>
      {rows(count).map(index => mobile ? (
        <div key={index} className="flex items-center gap-3 py-3">
          <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
          <Skeleton className="h-10 w-24 rounded-[12px]" />
        </div>
      ) : (
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-4 py-4">
          <div className="space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
          <div className="space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-2/5" /></div>
          <Skeleton className="h-9 w-32 rounded-[12px]" />
        </div>
      ))}
    </div>
  )
}

export function AppreciatingRowsSkeleton({ count = 3, mobile = false }: { count?: number; mobile?: boolean }) {
  return (
    <div aria-busy="true" className="divide-y divide-surface-border">
      <LoadingLabel>top appreciating properties</LoadingLabel>
      {rows(count).map(index => (
        <div key={index} className={`flex items-center gap-3 ${mobile ? "py-3" : "py-4"}`}>
          {!mobile && <Skeleton className="h-6 w-6 rounded-full" />}
          <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
          <Skeleton className="h-5 w-16" />
        </div>
      ))}
    </div>
  )
}

const title = "text-[17px] font-extrabold leading-6 text-ink"
const mobileTitle = "text-[16px] font-extrabold leading-6"
const mobileCard = "rounded-[20px] border border-surface-border bg-surface text-ink"

function SnapshotSkeleton({ className }: { className: string }) {
  return (
    <DashCard className={className}>
      <SectionLabel as="h2">Portfolio snapshot</SectionLabel>
      <ActivePropertiesSkeleton />
      <ul className="mt-4 divide-y divide-surface-border border-t border-surface-border">
        {[["Upcoming touchpoints", "Next 180 days"], ["Needs attention", "Systems overdue for replacement"], ["Top appreciating", "Estimated gain"]].map(([label, note]) => (
          <li key={label} className="flex items-center gap-3 py-4">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-5 text-ink">{label}</span>
              <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-ink-muted">{note}</span>
            </span>
            <Skeleton className="h-7 w-14" />
          </li>
        ))}
      </ul>
    </DashCard>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="min-h-full bg-page font-manrope text-ink">
      <div className="hidden flex-col gap-6 px-8 pb-10 pt-7 md:flex">
        <div className="flex flex-wrap gap-6">
          <DashCard className="flex-[2_1_620px]"><OutreachSkeleton /></DashCard>
          <SnapshotSkeleton className="flex-[1_1_300px]" />
        </div>
        <div className="flex flex-wrap gap-6">
          <DashCard className="flex-[3_1_560px]">
            <div className="flex items-center gap-3"><IconSquare tone="red"><AlertCircle className="h-[18px] w-[18px]" /></IconSquare><h2 className={title}>Needs attention</h2></div>
            <AttentionRowsSkeleton />
          </DashCard>
          <DashCard className="flex-[2_1_340px]">
            <div className="mb-3 flex items-center gap-3"><IconSquare tone="green"><TrendingUp className="h-[18px] w-[18px]" /></IconSquare><h2 className={title}>Top appreciating</h2></div>
            <AppreciatingRowsSkeleton />
          </DashCard>
        </div>
        <DashCard>
          <h2 className={title}>Recently sent alerts</h2>
          <div className="mt-3 divide-y divide-surface-border">
            {rows(3).map(index => <div key={index} className="flex items-center gap-6 px-3 py-4"><Skeleton className="h-8 flex-1" /><Skeleton className="h-8 flex-1" /><Skeleton className="h-6 w-16 rounded-full" /><Skeleton className="h-4 w-24" /></div>)}
          </div>
        </DashCard>
      </div>

      <div className="flex flex-col gap-[18px] px-4 pb-6 pt-[18px] md:hidden">
        <div className="space-y-2"><Skeleton className="h-4 w-36" /><Skeleton className="h-7 w-48" /></div>
        <div className={`${mobileCard} overflow-hidden`}><OutreachMobileSkeleton /></div>
        <div className="grid grid-cols-2 gap-3">
          {["Active", "Touchpoints", "Needs attention", "Appreciating"].map(label => (
            <div key={label} className={`${mobileCard} space-y-2 p-[14px]`}>
              <p className="text-[11px] font-bold uppercase leading-4 tracking-[0.08em] text-ink-muted">{label}</p>
              <Skeleton className="h-6 w-16" /><Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
        <div className={`${mobileCard} p-4`}><h2 className={mobileTitle}>Needs attention</h2><AttentionRowsSkeleton count={3} mobile /></div>
        <div className={`${mobileCard} p-4`}><h2 className={mobileTitle}>Top appreciating</h2><AppreciatingRowsSkeleton mobile /></div>
      </div>
    </div>
  )
}
