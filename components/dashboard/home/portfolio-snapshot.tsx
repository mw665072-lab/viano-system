"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { Lock } from "lucide-react"
import { usePlanUpgrade } from "@/components/billing/use-plan-upgrade"
import { CardError, DashCard, FOCUS_RING, LoadingLabel, ProgressBar, SectionLabel, Skeleton } from "./ui"
import { usePortfolio, type MetricState } from "./use-portfolio"

const HREF = {
  properties: "/manage-properties",
  messages: "/messages",
  attention: "/requiring-action",
  appreciating: "/top-appreciating-properties",
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`
}

function LockedValue({ small = false }: { small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 font-bold text-ink-muted ${small ? "text-[12px]" : "text-sm"}`}>
      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
      Paid feature
    </span>
  )
}

// ---------------------------------------------------------------- desktop

interface RowProps {
  href: string
  title: string
  subtitle: string
  state: MetricState<unknown>
  value: (state: Extract<MetricState<unknown>, { status: "ready" }>) => ReactNode
}

/** A whole-row link: title and note on the left, a big number and › on the right. */
function SnapshotRow({ href, title, subtitle, state, value }: RowProps) {
  const left = (
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-bold leading-5 text-ink">{title}</span>
      <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-ink-muted">{subtitle}</span>
    </span>
  )
  // A failed number can't sit inside a link with its own Retry button: the row becomes plain text.
  if (state.status === "error") {
    return (
      <li className="flex flex-wrap items-center gap-3 py-4">
        {left}
        <CardError onRetry={state.retry} className="!px-3 !py-2" />
      </li>
    )
  }
  return (
    <li>
      <Link href={href} className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-4 hover:bg-control-hover ${FOCUS_RING}`}>
        {left}
        <span className="flex flex-none items-center gap-2">
          {state.status === "loading" ? (
            <Skeleton className="h-7 w-14" />
          ) : state.status === "locked" ? (
            <LockedValue />
          ) : (
            value(state)
          )}
          <span aria-hidden="true" className="text-xl leading-none text-ink-muted">›</span>
        </span>
      </Link>
    </li>
  )
}

function ActiveProperties({ state }: { state: MetricState<{ active: number; limit: number }> }) {
  const upgrade = usePlanUpgrade()
  if (state.status === "loading") {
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
  if (state.status !== "ready") return <CardError onRetry={state.status === "error" ? state.retry : () => {}} className="mt-4" />
  const { active, limit } = state.value
  const left = Math.max(0, limit - active)
  return (
    <div className="mt-4">
      <div className="flex items-end justify-between gap-3">
        <p className="text-[15px] font-bold text-ink">Active properties</p>
        <p className="text-[24px] font-extrabold leading-7 text-ink">
          {active}
          <span className="text-[14px] font-bold text-ink-muted"> / {limit}</span>
        </p>
      </div>
      <ProgressBar value={active} max={limit} className="mt-3 h-2" label="Active properties used of your plan" />
      <p className="mt-2 text-[13px] leading-[18px] text-ink-muted">
        {plural(left, "slot")} left{upgrade.planName ? ` on ${upgrade.planName}` : ""}
        {!upgrade.isTopPlan && !upgrade.brokerageFunded && (
          <>
            {" · "}
            <button type="button" onClick={upgrade.upgrade} className={`rounded-sm font-bold text-primary-strong underline-offset-2 hover:underline ${FOCUS_RING}`}>
              Upgrade
            </button>
          </>
        )}
      </p>
      {upgrade.modal}
    </div>
  )
}

export function PortfolioSnapshot({ className = "" }: { className?: string }) {
  const portfolio = usePortfolio()
  const appreciating = portfolio.appreciating
  return (
    <DashCard aria-labelledby="portfolio-title" className={className}>
      <SectionLabel as="h2" id="portfolio-title">Portfolio snapshot</SectionLabel>
      <ActiveProperties state={portfolio.active} />
      <ul className="mt-4 divide-y divide-surface-border border-t border-surface-border">
        <SnapshotRow
          href={HREF.messages}
          title="Upcoming touchpoints"
          subtitle="Next 180 days"
          state={portfolio.upcoming}
          value={state => <span className="text-[24px] font-extrabold leading-7 text-ink">{state.value as number}</span>}
        />
        <SnapshotRow
          href={HREF.attention}
          title="Needs attention"
          subtitle="Systems overdue for replacement"
          state={portfolio.needsAttention}
          value={state => <span className="text-[24px] font-extrabold leading-7 text-danger-ink">{state.value as number}</span>}
        />
        <SnapshotRow
          href={HREF.appreciating}
          title="Top appreciating"
          subtitle={appreciating.status === "ready" ? `${plural(appreciating.value.count, "property", "properties")} · est. gain` : "Estimated gain"}
          state={appreciating}
          value={state => <span className="text-[24px] font-extrabold leading-7 text-success-ink">{(state.value as { gain: string }).gain}</span>}
        />
      </ul>
    </DashCard>
  )
}

// ---------------------------------------------------------------- phone tiles

function Tile({ href, label, state, children, note }: { href: string; label: string; state: MetricState<unknown>; children?: ReactNode; note?: ReactNode }) {
  const body = (
    <>
      <span className="block text-[11px] font-bold uppercase leading-4 tracking-[0.08em] text-ink-muted">{label}</span>
      {state.status === "loading" ? (
        <span aria-busy="true" className="mt-2 block space-y-2">
          <LoadingLabel>{label.toLowerCase()}</LoadingLabel>
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-3 w-20" />
        </span>
      ) : state.status === "locked" ? (
        <span className="mt-2 block"><LockedValue small /></span>
      ) : state.status === "ready" ? (
        <span className="mt-1 block min-w-0">{children}{note}</span>
      ) : null}
    </>
  )
  const box = "block min-w-0 rounded-[20px] border border-surface-border bg-surface p-[14px] text-ink"
  if (state.status === "error") {
    return (
      <div className={box}>
        {body}
        <span className="mt-1 block text-[12px] text-chip-red-ink">Couldn&apos;t load this.</span>
        <button type="button" onClick={state.retry} className={`min-h-11 text-[13px] font-bold text-primary-strong underline underline-offset-2 ${FOCUS_RING}`}>
          Retry
        </button>
      </div>
    )
  }
  return (
    <Link href={href} className={`${box} min-h-11 hover:bg-control-hover ${FOCUS_RING}`}>
      {body}
    </Link>
  )
}

/** Big tile number that shrinks for long values instead of overflowing the tile. */
function TileValue({ children, className = "text-ink" }: { children: ReactNode; className?: string }) {
  return <span className={`block truncate text-[clamp(18px,5.6vw,22px)] font-extrabold leading-7 ${className}`}>{children}</span>
}

export function SnapshotTiles() {
  const portfolio = usePortfolio()
  const { active, upcoming, needsAttention, appreciating } = portfolio
  return (
    <section aria-label="Portfolio snapshot" className="grid grid-cols-2 gap-3">
      <Tile href={HREF.properties} label="Active" state={active}>
        {active.status === "ready" && (
          <>
            <span className="block truncate leading-7">
              <span className="text-[clamp(18px,5.6vw,22px)] font-extrabold text-ink">{active.value.active}</span>
              <span className="text-[13px] font-bold text-ink-muted"> / {active.value.limit}</span>
            </span>
            <ProgressBar value={active.value.active} max={active.value.limit} className="mt-2 h-1.5" label="Active properties used of your plan" />
          </>
        )}
      </Tile>
      <Tile href={HREF.messages} label="Touchpoints" state={upcoming} note={<span className="block truncate text-[12px] text-ink-muted">Next 180 days</span>}>
        {upcoming.status === "ready" && <TileValue>{upcoming.value}</TileValue>}
      </Tile>
      <Tile href={HREF.attention} label="Needs attention" state={needsAttention} note={<span className="block truncate text-[12px] text-ink-muted">Systems overdue</span>}>
        {needsAttention.status === "ready" && <TileValue className="text-danger-ink">{needsAttention.value}</TileValue>}
      </Tile>
      <Tile
        href={HREF.appreciating}
        label="Appreciating"
        state={appreciating}
        note={appreciating.status === "ready" ? <span className="block truncate text-[12px] text-ink-muted">{plural(appreciating.value.count, "property", "properties")}</span> : null}
      >
        {appreciating.status === "ready" && <TileValue className="text-success-ink">{appreciating.value.gain}</TileValue>}
      </Tile>
    </section>
  )
}
