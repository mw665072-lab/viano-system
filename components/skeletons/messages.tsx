import { Skeleton } from "@/components/ui/skeleton"

/** Loading layouts of Messages, shared by the workspace's own panels and the page's first load. */

export function QueueSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-1 p-2" aria-busy="true">
      <span role="status" className="sr-only">Loading messages</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-3 px-3 py-3">
          <Skeleton className="h-10 w-10 flex-none rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/4 rounded" />
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function PanelSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <span role="status" className="sr-only">Loading message</span>
      <div className="flex gap-2">
        <Skeleton className="h-6 w-40 rounded-full" />
        <Skeleton className="h-6 w-24 rounded-full" />
      </div>
      <Skeleton className="h-7 w-3/4 rounded" />
      <Skeleton className="h-4 w-1/2 rounded" />
      <Skeleton className="h-16 w-full rounded-[14px]" />
      <Skeleton className="h-3 w-56 rounded" />
      <Skeleton className="h-52 w-full rounded-[14px]" />
    </div>
  )
}

export function MobileCardSkeleton() {
  return (
    <div className="space-y-3 rounded-[20px] border border-surface-border bg-surface p-4" aria-busy="true">
      <div className="flex items-center gap-3.5">
        <Skeleton className="h-16 w-16 rounded-[14px]" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-1/2 rounded" />
          <Skeleton className="h-3.5 w-3/4 rounded" />
          <Skeleton className="h-3 w-1/3 rounded" />
        </div>
      </div>
      <Skeleton className="h-14 w-full rounded-[12px]" />
      <Skeleton className="h-24 w-full rounded-[14px]" />
      <Skeleton className="h-12 w-full rounded-[12px]" />
    </div>
  )
}

const column = "min-h-0 min-w-0 overflow-hidden rounded-[24px] border border-surface-border bg-surface"

export function ClientColumnSkeleton() {
  return (
    <div className={`${column} hidden flex-[1_1_240px] space-y-3 p-6 xl:block xl:max-w-[280px]`} aria-hidden="true">
      <Skeleton className="h-12 w-12 rounded-full" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-full" /><Skeleton className="h-10 w-full rounded-[12px]" />
    </div>
  )
}

export function MessagesSkeleton() {
  return (
    <div className="h-full font-manrope text-ink">
      <div className="hidden h-full min-h-0 flex-col gap-5 overflow-hidden px-6 pb-6 pt-6 md:flex lg:px-8">
        <div className="flex flex-none flex-wrap items-center gap-3">
          <Skeleton className="h-11 w-72 rounded-[12px]" />
          <Skeleton className="h-10 w-56 rounded-[12px]" />
          <Skeleton className="ml-auto h-10 w-48 rounded-[12px]" />
        </div>
        <div className="flex min-h-0 flex-1 gap-5">
          <div className={`${column} flex-[1_1_280px] p-2 md:max-w-[320px]`}><QueueSkeleton /></div>
          <div className={`${column} flex-[3_1_440px] p-6`}><PanelSkeleton /></div>
          <ClientColumnSkeleton />
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pb-6 pt-4 md:hidden">
        <h2 className="text-[24px] font-extrabold leading-tight">Messages</h2>
        <Skeleton className="h-12 w-full rounded-[12px]" />
        <MobileCardSkeleton />
        <MobileCardSkeleton />
      </div>
    </div>
  )
}

export function ReconnectionRowsSkeleton({ label = "reconnections" }: { label?: string }) {
  return (
    <div className="space-y-3" aria-busy="true">
      <span role="status" className="sr-only">Loading {label}</span>
      {[0, 1, 2].map(i => (
        <div key={i} className="space-y-3 rounded-2xl border border-surface-border bg-surface p-5">
          <div className="flex justify-between gap-3"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-24" /></div>
          <Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3.5 w-1/2" />
        </div>
      ))}
    </div>
  )
}

export function ReconnectionsSkeleton() {
  return (
    <div className="h-full p-4 sm:p-7">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="space-y-3"><Skeleton className="h-4 w-56" /><Skeleton className="h-7 w-72 max-w-full" /><Skeleton className="h-4 w-full" /></div>
        <div className="space-y-3 rounded-2xl border border-surface-border bg-surface p-5"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /></div>
        <Skeleton className="h-6 w-52" />
        <ReconnectionRowsSkeleton />
      </div>
    </div>
  )
}

export function ContactedRowsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={`px-4 py-3 flex items-center gap-3 ${i !== 4 ? "border-b border-gray-100 dark:border-white/10" : ""}`}>
          <Skeleton className="w-10 h-10 rounded-full flex-shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <Skeleton className="h-4 w-32 max-w-full" />
            <Skeleton className="h-3 w-48 max-w-full" />
          </div>
          <Skeleton className="h-8 w-[100px] rounded-lg flex-shrink-0" />
        </div>
      ))}
    </div>
  )
}

export function ContactedSkeleton() {
  return (
    <div className="h-full p-4">
      <div className="h-full overflow-hidden rounded-2xl border border-surface-border bg-surface">
        <div className="space-y-3 border-b border-surface-border px-4 pb-3 pt-4"><Skeleton className="h-6 w-44" /><Skeleton className="h-10 w-full rounded-lg" /></div>
        <ContactedRowsSkeleton />
      </div>
    </div>
  )
}
