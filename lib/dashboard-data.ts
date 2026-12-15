"use client"

import { billingAPI, outreachAPI, processAPI, propertyAPI, type PropertyOpportunitiesResponse } from "./api"
import { fetchShared, useSharedRequest } from "./shared-request"

/**
 * Dashboard reads, shared through one cache so the stat cards, the dashboard panels and their
 * "View all" pages send one request per endpoint instead of one per component (and per StrictMode
 * effect run).
 */
export const DASHBOARD_KEYS = {
  quota: "property:bulk-upload-quota",
  touchpoints: (days: number) => `property:upcoming-touchpoints:${days}`,
  requiringAction: "property:requiring-action",
  scheduledAlerts: "property:scheduled-alerts",
  opportunities: "property:opportunities",
  /** `month` is "YYYY-MM"; "current" lets the server pick this month (Eastern time). */
  outreachMonth: (month: string) => `outreach:month:${month}`,
  outreachContacted: "outreach:contacted",
  billing: "billing:status",
} as const

export const useUploadQuotaData = (enabled = true) => useSharedRequest(enabled ? DASHBOARD_KEYS.quota : null, propertyAPI.getBulkUploadQuota)

export const useUpcomingTouchpoints = (days: number) =>
  useSharedRequest(DASHBOARD_KEYS.touchpoints(days), () => propertyAPI.getUpcomingTouchpoints(days))

export const useRequiringAction = () => useSharedRequest(DASHBOARD_KEYS.requiringAction, propertyAPI.getRequiringAction)

export const useScheduledAlerts = () => useSharedRequest(DASHBOARD_KEYS.scheduledAlerts, propertyAPI.getScheduledAlerts)

/** Paid data: pass `enabled: false` until valuation access is confirmed, so nothing is requested. */
export const useOpportunities = (enabled = true) =>
  useSharedRequest<PropertyOpportunitiesResponse>(enabled ? DASHBOARD_KEYS.opportunities : null, propertyAPI.getOpportunities)

/** The monthly message queue (pure database read). Omit `month` for the current month. */
export const useOutreachMonth = (month?: string | null, enabled = true) =>
  useSharedRequest(enabled ? DASHBOARD_KEYS.outreachMonth(month || "current") : null, () => outreachAPI.getMonth(month || undefined))

/** Recently contacted (marked sent), newest first. */
export const useOutreachContacted = () => useSharedRequest(DASHBOARD_KEYS.outreachContacted, () => outreachAPI.getContacted(50))

/** Plan, plan name and limits. The same cache entry as fetchBillingStatus. */
export const useBillingStatus = () => useSharedRequest(DASHBOARD_KEYS.billing, billingAPI.getStatus)

/**
 * Page-load reads that are joined while in flight but never reused once answered: React StrictMode's
 * second effect run, or two components loading together, send one request, and every later load
 * still asks the server. Refreshes after a change call the API directly.
 */
const JOIN_IN_FLIGHT = 0
export const fetchUserProperties = (includeBrokerageLocked = false) => fetchShared(
  includeBrokerageLocked ? "property:my-properties:brokerage" : "property:my-properties",
  () => propertyAPI.getUserProperties(includeBrokerageLocked), JOIN_IN_FLIGHT,
)
export const fetchUserProcesses = () => fetchShared("process:my-processes", processAPI.getUserProcesses, JOIN_IN_FLIGHT)
export const fetchBillingStatus = () => fetchShared(DASHBOARD_KEYS.billing, billingAPI.getStatus, JOIN_IN_FLIGHT)

/** A readable message for a failed dashboard read. */
export function errorMessage(error: unknown, fallback = "Failed to load"): string {
  return error instanceof Error && error.message ? error.message : fallback
}
