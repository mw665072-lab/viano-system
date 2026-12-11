"use client"

import React, { useState, useCallback } from "react"
import { X, ChevronRight, AlertTriangle, AlertCircle, ArrowRight, Loader2, CheckCircle2 } from "lucide-react"
import Link from "next/link"
import Image from "next/image"
import { propertyAPI, RequiringActionProperty, FlaggedSystem } from "@/lib/api"
import { errorMessage, useRequiringAction } from "@/lib/dashboard-data"
import { Skeleton } from "@/components/ui/skeleton"

// Determine tag color based on alert_tier and percentage_used
function getTagStyle(alertTier: string, percentageUsed: number) {
  const isTier2 = alertTier === "Tier 2"

  if (isTier2) {
    // Critical — always red
    return { bg: "bg-red-50 dark:bg-red-500/15", text: "text-red-600 dark:text-red-400", border: "border-red-200" }
  }

  // Tier 1 — color based on percentage_used
  if (percentageUsed >= 80) {
    return { bg: "bg-orange-50 dark:bg-orange-500/15", text: "text-orange-600 dark:text-orange-400", border: "border-orange-200" }
  }
  if (percentageUsed >= 60) {
    return { bg: "bg-amber-50 dark:bg-amber-500/15", text: "text-amber-600 dark:text-amber-400", border: "border-amber-200" }
  }
  if (percentageUsed >= 40) {
    return { bg: "bg-blue-50 dark:bg-blue-500/15", text: "text-blue-600 dark:text-blue-400", border: "border-blue-200" }
  }
  return { bg: "bg-emerald-50 dark:bg-emerald-500/15", text: "text-emerald-600 dark:text-emerald-400", border: "border-emerald-200" }
}

// Human-readable system type label
function getSystemLabel(systemType: string) {
  const labels: Record<string, string> = {
    roof_shingle: "Roof",
    roof_tile: "Roof",
    roof_metal: "Roof",
    roof_flat: "Roof",
    water_heater: "Water Heater",
    hvac: "HVAC",
    ac: "A/C",
    electrical: "Electrical",
    plumbing: "Plumbing",
    anniversary: "Anniversary",
    equity: "Equity",
  }
  return (
    labels[systemType] ||
    systemType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  )
}

// Flatten all flagged systems across properties into a single sorted list
function flattenFlaggedItems(data: RequiringActionProperty[]) {
  const items: Array<{ property: RequiringActionProperty; system: FlaggedSystem }> = []

  data.forEach((property) => {
    property.flagged_systems.forEach((system) => {
      items.push({ property, system })
    })
  })

  // Sort: Tier 2 first, then highest percentage_used
  items.sort((a, b) => {
    const aTier = a.system.alert_tier === "Tier 2" ? 0 : 1
    const bTier = b.system.alert_tier === "Tier 2" ? 0 : 1
    if (aTier !== bTier) return aTier - bTier
    return b.system.percentage_used - a.system.percentage_used
  })

  return items
}

export function RequiringActionPanel() {
  const request = useRequiringAction()
  const data = request.data ?? []
  const isLoading = request.isLoading
  const error = request.error ? errorMessage(request.error) : null
  const { mutate } = request
  const [dismissingId, setDismissingId] = useState<string | null>(null)

  const handleDismiss = useCallback(async (systemId: string) => {
    setDismissingId(systemId)
    try {
      await propertyAPI.dismissSystem(systemId)
      // Remove the dismissed system everywhere this list is shown
      mutate((prev = []) =>
        prev
          .map((property) => ({
            ...property,
            flagged_systems: property.flagged_systems.filter(
              (s) => s.system_id !== systemId
            ),
          }))
          .filter((property) => property.flagged_systems.length > 0)
      )
    } catch (err) {
      console.error("Dismiss error:", err)
    } finally {
      setDismissingId(null)
    }
  }, [mutate])

  const items = flattenFlaggedItems(data)
  const displayItems = items.slice(0, 5)
  const hiddenCount = items.length - 5

  return (
    <div className="bg-white dark:bg-[#1a1a1a] dark:border dark:border-white/10 w-full rounded-[32px] p-4 md:p-6 lg:p-[32px]">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 md:pb-3 mb-0 border-b border-gray-100 dark:border-white/10">
        <div className="flex items-center gap-3">
          <AlertCircle className="w-5 h-5 md:w-6 md:h-6 text-[#BB0000] flex-shrink-0" />
          <h2
            className="text-sm md:text-base font-bold uppercase tracking-wide text-[#6E6355] dark:text-gray-300"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            Properties Requiring Attention
          </h2>
        </div>
        <Link
          href="/requiring-action"
          className="inline-flex items-center gap-2 bg-[#F9F9F7] dark:bg-white/5 border border-[#F3F4F4] dark:border-white/10 rounded-xl px-4 py-2 text-sm font-semibold text-[#1F1F1F] dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          View All
          <ArrowRight className="w-4 h-4 text-[#1F1F1F] dark:text-gray-200" />
        </Link>
      </div>

      {/* Loading State — Desktop */}
      {isLoading && (
        <div className="hidden md:flex md:flex-col @container">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className={`flex items-start @2xl:items-center gap-3 @2xl:gap-4 py-[10px] ${
                index < 4 ? "border-b border-[#E8ECF0] dark:border-white/10" : ""
              } px-2 -mx-2`}
            >
              <Skeleton className="w-[52px] h-[52px] rounded-xl flex-none" />
              <div className="flex-1 min-w-0 flex flex-col gap-2 @2xl:flex-row @2xl:items-center @2xl:gap-4">
                <div className="min-w-0 @2xl:flex-1 flex flex-col gap-1.5">
                  <Skeleton className="h-4 w-3/4 rounded" />
                  <Skeleton className="h-3 w-1/2 rounded" />
                </div>
                <div className="min-w-0 @2xl:flex-1 flex items-center gap-2 @2xl:gap-4">
                  <Skeleton className="h-6 w-20 rounded-full flex-none" />
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <Skeleton className="h-4 w-3/4 rounded" />
                    <Skeleton className="h-3 w-1/2 rounded" />
                  </div>
                </div>
              </div>
              <Skeleton className="w-7 h-7 rounded-full flex-none" />
            </div>
          ))}
        </div>
      )}

      {/* Loading State — Mobile */}
      {isLoading && (
        <div className="md:hidden space-y-3 mt-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="p-4 rounded-2xl border border-gray-100 dark:border-white/10"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="w-12 h-12 rounded-lg flex-shrink-0" />
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <Skeleton className="h-4 w-3/4 rounded" />
                  <Skeleton className="h-3 w-1/2 rounded" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-4 w-2/3 rounded" />
              <Skeleton className="mt-2 h-3 w-1/2 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {error && !isLoading && (
        <div className="flex items-center gap-3 py-4 px-4 bg-red-50 rounded-xl border border-red-100">
          <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p
            className="text-sm text-red-600"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            {error}
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && items.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center mb-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <p
            className="text-sm font-semibold text-[#0C1D38] dark:text-white"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            No properties require action
          </p>
          <p
            className="text-xs text-gray-400 mt-0.5 max-w-[220px]"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            All systems are within their expected lifespan.
          </p>
        </div>
      )}

      {/* List — Desktop. Sized by the card (container query), not the window: the badge and alert
          sit under the address until the card is wide enough for one row. */}
      {!isLoading && items.length > 0 && (
        <div className="hidden md:flex md:flex-col @container">
          {displayItems.map(({ property, system }, index) => {
            const tagStyle = getTagStyle(system.alert_tier, system.percentage_used)
            const tagLabel = getSystemLabel(system.system_type)
            const isDismissing = dismissingId === system.system_id
            const address = property.address || property.property_name

            return (
              <div
                key={system.system_id}
                className={`group flex items-start @2xl:items-center gap-3 @2xl:gap-4 py-[10px] ${
                  index < displayItems.length - 1 ? "border-b border-[#E8ECF0] dark:border-white/10" : ""
                } hover:bg-orange-50 dark:hover:bg-white/5 transition-colors px-2 -mx-2 rounded-lg`}
              >
                {/* Property Image */}
                <div className="relative w-[52px] h-[52px] flex-none rounded-xl overflow-hidden bg-gray-200 dark:bg-white/10">
                  <Image
                    src="/property-default-v2.png"
                    alt={property.property_name}
                    fill
                    sizes="52px"
                    className="object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1.5 @2xl:flex-row @2xl:items-center @2xl:gap-4">
                  {/* Address + Location */}
                  <div className="min-w-0 @2xl:flex-1">
                    <h3
                      className="text-sm font-bold text-[#0C1D38] dark:text-white line-clamp-2 break-words"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                      title={address}
                    >
                      {address}
                    </h3>
                    <p
                      className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                      title={property.location}
                    >
                      {property.location}
                    </p>
                  </div>

                  <div className="min-w-0 @2xl:flex-1 flex items-start @2xl:items-center gap-2 @2xl:gap-4">
                    {/* Colored System Tag */}
                    <div className="flex-none @2xl:w-[120px] flex items-center @2xl:justify-center">
                      <span
                        className={`inline-flex items-center px-3 py-1 text-[11px] font-bold rounded-full border ${tagStyle.bg} ${tagStyle.text} ${tagStyle.border} whitespace-nowrap`}
                        style={{ fontFamily: "Manrope, sans-serif" }}
                      >
                        {tagLabel}
                      </span>
                    </div>

                    {/* Action Label + Timeframe */}
                    <div className="flex-1 min-w-0">
                      <p
                        className="text-sm font-semibold text-[#0C1D38] dark:text-white line-clamp-2 break-words"
                        style={{ fontFamily: "Manrope, sans-serif" }}
                        title={system.action_label}
                      >
                        {system.action_label}
                      </p>
                      <p
                        className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate"
                        style={{ fontFamily: "Manrope, sans-serif" }}
                        title={system.timeframe}
                      >
                        {system.timeframe}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Dismiss Button */}
                <button
                  onClick={() => handleDismiss(system.system_id)}
                  disabled={isDismissing}
                  className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-200 dark:hover:bg-white/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors flex-none disabled:opacity-50"
                  title="Dismiss"
                  aria-label={`Dismiss ${tagLabel} alert for ${address}`}
                >
                  {isDismissing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <X className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )
          })}

        </div>
      )}

      {/* List — Mobile cards */}
      {!isLoading && items.length > 0 && (
        <div className="md:hidden space-y-3 mt-3">
          {displayItems.map(({ property, system }) => {
            const tagStyle = getTagStyle(system.alert_tier, system.percentage_used)
            const tagLabel = getSystemLabel(system.system_type)
            const isDismissing = dismissingId === system.system_id

            return (
              <div
                key={system.system_id}
                className="p-4 rounded-2xl border border-gray-100 dark:border-white/10"
              >
                {/* Top row: image + address + dismiss */}
                <div className="flex items-start gap-3">
                  <div className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden bg-gray-200 dark:bg-white/10">
                    <Image
                      src="/property-default-v2.png"
                      alt={property.property_name}
                      fill
                      sizes="48px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3
                      className="text-sm font-bold text-[#0C1D38] dark:text-white truncate"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      {property.address || property.property_name}
                    </h3>
                    <p
                      className="text-xs text-gray-400 mt-0.5 truncate"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      {property.location}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDismiss(system.system_id)}
                    disabled={isDismissing}
                    className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors flex-shrink-0 disabled:opacity-50"
                    title="Dismiss"
                  >
                    {isDismissing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* System tag */}
                <div className="mt-3 flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center px-3 py-1 text-[11px] font-bold rounded-full border ${tagStyle.bg} ${tagStyle.text} ${tagStyle.border} whitespace-nowrap`}
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    {tagLabel}
                  </span>
                </div>

                {/* Action label + timeframe */}
                <p
                  className="mt-2 text-sm font-semibold text-[#0C1D38] dark:text-white"
                  style={{ fontFamily: "Manrope, sans-serif" }}
                >
                  {system.action_label}
                </p>
                <p
                  className="text-xs text-gray-400 mt-0.5"
                  style={{ fontFamily: "Manrope, sans-serif" }}
                >
                  {system.timeframe}
                </p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default RequiringActionPanel
