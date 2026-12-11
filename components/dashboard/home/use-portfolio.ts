"use client"

import { isAccessDenied, shouldRequestPaidData, useCapabilities, useFeatureAccess } from "@/components/billing/capabilities"
import { useOpportunities, useRequiringAction, useUpcomingTouchpoints, useUploadQuotaData } from "@/lib/dashboard-data"
import { flaggedSystemCount, formatGain, totalGain } from "@/lib/dashboard-view"

export type MetricState<T> =
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "locked" }
  | { status: "ready"; value: T }

function metric<T>(request: { isLoading: boolean; error: unknown; data: unknown; refresh: () => Promise<unknown> }, value: () => T): MetricState<T> {
  if (request.isLoading) return { status: "loading" }
  if (request.error || request.data === undefined) return { status: "error", retry: () => { void request.refresh() } }
  return { status: "ready", value: value() }
}

/**
 * The portfolio numbers, each loading and failing on its own:
 * - active / limit: the property quota (GET /api/property/bulk-upload/quota)
 * - touchpoints: GET /api/property/upcoming-touchpoints?days=180
 * - needs attention: flagged systems from GET /api/property/requiring-action
 * - top appreciating: GET /api/property/opportunities (paid: property_valuation). Requested alongside
 *   the access check, never after it; only a known lock (or a 402/403) shows it locked.
 */
export function usePortfolio() {
  const quota = useUploadQuotaData()
  const touchpoints = useUpcomingTouchpoints(180)
  const attention = useRequiringAction()
  const access = useFeatureAccess("property_valuation")
  const { refresh: recheckAccess } = useCapabilities()
  const opportunities = useOpportunities(shouldRequestPaidData(access))

  const active = metric(quota, () => ({ active: quota.data!.current_count, limit: quota.data!.max_allowed }))
  const upcoming = metric(touchpoints, () => touchpoints.data!.count)
  const needsAttention = metric(attention, () => flaggedSystemCount(attention.data))

  let appreciating: MetricState<{ count: number; gain: string }>
  if (access === "locked" || isAccessDenied(opportunities.error)) appreciating = { status: "locked" }
  else if (access === "unknown") appreciating = { status: "loading" }
  else if (access === "unavailable") appreciating = { status: "error", retry: recheckAccess }
  else
    appreciating = metric(opportunities, () => {
      // The count and the gain cover the same listed properties.
      const properties = opportunities.data!.properties ?? []
      return { count: properties.length, gain: formatGain(totalGain(properties)) }
    })

  return { active, upcoming, needsAttention, appreciating }
}
