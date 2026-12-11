"use client"

import { billingAPI, processAPI, propertyAPI, type PropertyOpportunitiesResponse } from "./api"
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
} as const

export const useUploadQuotaData = () => useSharedRequest(DASHBOARD_KEYS.quota, propertyAPI.getBulkUploadQuota)

export const useUpcomingTouchpoints = (days: number) =>
  useSharedRequest(DASHBOARD_KEYS.touchpoints(days), () => propertyAPI.getUpcomingTouchpoints(days))

export const useRequiringAction = () => useSharedRequest(DASHBOARD_KEYS.requiringAction, propertyAPI.getRequiringAction)

export const useScheduledAlerts = () => useSharedRequest(DASHBOARD_KEYS.scheduledAlerts, propertyAPI.getScheduledAlerts)

/** Paid data: pass `enabled: false` until valuation access is confirmed, so nothing is requested. */
export const useOpportunities = (enabled = true) =>
  useSharedRequest<PropertyOpportunitiesResponse>(enabled ? DASHBOARD_KEYS.opportunities : null, propertyAPI.getOpportunities)

/**
 * Page-load reads that are joined while in flight but never reused once answered: React StrictMode's
 * second effect run, or two components loading together, send one request, and every later load
 * still asks the server. Refreshes after a change call the API directly.
 */
const JOIN_IN_FLIGHT = 0
export const fetchUserProperties = () => fetchShared("property:my-properties", propertyAPI.getUserProperties, JOIN_IN_FLIGHT)
export const fetchUserProcesses = () => fetchShared("process:my-processes", processAPI.getUserProcesses, JOIN_IN_FLIGHT)
export const fetchBillingStatus = () => fetchShared("billing:status", billingAPI.getStatus, JOIN_IN_FLIGHT)

/** A readable message for a failed dashboard read. */
export function errorMessage(error: unknown, fallback = "Failed to load"): string {
  return error instanceof Error && error.message ? error.message : fallback
}
