"use client"

import { TrendingUp } from "lucide-react"
import {
  deniedCapability,
  isAccessDenied,
  LockedFeatureNotice,
  shouldRequestPaidData,
  useCapabilities,
  useFeatureAccess,
} from "@/components/billing/capabilities"
import type { PropertyOpportunityItem } from "@/lib/api"
import { useOpportunities } from "@/lib/dashboard-data"
import { appreciationRows, formatGain } from "@/lib/appreciation-view"
import { boughtLabel } from "@/lib/dashboard-view"
import { CardError, Chip, DashCard, IconSquare, LoadingLabel, Skeleton, ViewAllLink } from "./ui"

const VIEW_ALL = "/top-appreciating-properties"
const SHOWN = 3

/**
 * Top positive gains from GET /api/property/opportunities (paid: property_valuation). Only this card locks: the
 * request starts alongside the access check, and a known lock or a 402/403 shows the upgrade notice.
 * There is no endpoint that drafts or sends an equity update, so "Share update" isn't offered.
 */
function useTopAppreciating() {
  const access = useFeatureAccess("property_valuation")
  const { capabilities, refresh: recheckAccess } = useCapabilities()
  const opportunities = useOpportunities(shouldRequestPaidData(access))
  const denied = isAccessDenied(opportunities.error) ? opportunities.error : null
  const locked = access === "locked" ? capabilities.property_valuation ?? null : denied ? deniedCapability("property_valuation", denied) : null
  return {
    locked,
    onPlanChanged: () => { recheckAccess(); void opportunities.refresh() },
    isLoading: !locked && (access === "unknown" || opportunities.isLoading),
    failed: !locked && (access === "unavailable" || Boolean(opportunities.error)),
    retry: access === "unavailable" ? recheckAccess : () => { void opportunities.refresh() },
    properties: appreciationRows(opportunities.data?.properties ?? []).filter(property => property.appreciation_amount > 0).slice(0, SHOWN),
  }
}

function subtitle(property: PropertyOpportunityItem): string {
  return [property.location, boughtLabel(property.last_sale_date)].filter(Boolean).join(" · ")
}

function gainText(property: PropertyOpportunityItem): string {
  return formatGain(property.appreciation_amount)
}

function Empty() {
  return <p className="rounded-2xl bg-note px-4 py-4 text-sm text-ink-muted">No appreciation estimates yet.</p>
}

export function TopAppreciatingCard({ className = "" }: { className?: string }) {
  const top = useTopAppreciating()
  return (
    <DashCard aria-labelledby="appreciating-title" className={`flex flex-col ${className}`}>
      <div className="flex items-center gap-3">
        <IconSquare tone="green"><TrendingUp className="h-[18px] w-[18px]" /></IconSquare>
        <h2 id="appreciating-title" className="text-[17px] font-extrabold leading-6 text-ink">Top appreciating</h2>
        <span className="ml-auto"><ViewAllLink href={VIEW_ALL} describedBy="appreciating-title" /></span>
      </div>

      <div className="mt-3 flex-1">
        {top.locked ? (
          <LockedFeatureNotice capability={top.locked} onPlanChanged={top.onPlanChanged} />
        ) : top.isLoading ? (
          <div aria-busy="true" className="divide-y divide-surface-border">
            <LoadingLabel>top appreciating properties</LoadingLabel>
            {Array.from({ length: SHOWN }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-4">
                <Skeleton className="h-6 w-6 rounded-full" />
                <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        ) : top.failed ? (
          <CardError onRetry={top.retry} />
        ) : top.properties.length === 0 ? (
          <Empty />
        ) : (
          <ol aria-label="Top appreciating properties" className="divide-y divide-surface-border">
            {top.properties.map((property, index) => (
              <li key={property.property_id} className="flex items-center gap-3 py-4">
                <Chip tone="green" className="!px-2">
                  <span className="sr-only">Rank </span>{index + 1}
                </Chip>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-ink" title={property.address}>{property.address}</p>
                  <p className="truncate text-[13px] text-ink-muted">{subtitle(property)}</p>
                </div>
                <p className="flex-none text-right text-[15px] font-extrabold text-success-ink">
                  {gainText(property)}
                  <span className="sr-only"> estimated gain</span>
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>

      {!top.locked && (
        <p className="mt-4 rounded-2xl bg-note px-4 py-3 text-[13px] leading-5 text-ink-body">
          Equity updates are a low-pressure reason to reach out.
        </p>
      )}
    </DashCard>
  )
}

export function TopAppreciatingCardMobile() {
  const top = useTopAppreciating()
  return (
    <section aria-labelledby="appreciating-title-mobile" className="rounded-[20px] border border-surface-border bg-surface p-4 text-ink">
      <div className="flex items-center justify-between gap-3">
        <h2 id="appreciating-title-mobile" className="text-[16px] font-extrabold leading-6">Top appreciating</h2>
        <ViewAllLink href={VIEW_ALL} describedBy="appreciating-title-mobile" />
      </div>
      <div className="mt-1">
        {top.locked ? (
          <LockedFeatureNotice capability={top.locked} onPlanChanged={top.onPlanChanged} />
        ) : top.isLoading ? (
          <div aria-busy="true" className="divide-y divide-surface-border">
            <LoadingLabel>top appreciating properties</LoadingLabel>
            {Array.from({ length: SHOWN }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-3">
                <div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-3 w-3/5" /></div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        ) : top.failed ? (
          <CardError onRetry={top.retry} className="mt-2" />
        ) : top.properties.length === 0 ? (
          <div className="mt-2"><Empty /></div>
        ) : (
          <ol aria-label="Top appreciating properties" className="divide-y divide-surface-border">
            {top.properties.map(property => (
              <li key={property.property_id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-bold text-ink">{property.address}</p>
                  <p className="truncate text-[12px] text-ink-muted">{subtitle(property)}</p>
                </div>
                <p className="flex-none text-right text-[15px] font-extrabold text-success-ink">
                  {gainText(property)}
                  <span className="sr-only"> estimated gain</span>
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}
