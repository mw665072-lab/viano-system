"use client"

import React, { useState, useCallback } from "react"
import { X, AlertTriangle, Loader2, CheckCircle2 } from "lucide-react"
import Image from "next/image"
import { propertyAPI, RequiringActionProperty, FlaggedSystem } from "@/lib/api"
import { errorMessage, useRequiringAction } from "@/lib/dashboard-data"
import { Skeleton } from "@/components/ui/skeleton"

import { SystemIcon } from "@/components/manage-properties/detail/system-icon"
import { SystemsModal } from "@/components/manage-properties/detail/systems-modal"

const ITEMS_PER_PAGE = 15

function getTagStyle(alertTier: string, percentageUsed: number) {
  const isTier2 = alertTier === "Tier 2"
  if (isTier2) {
    return { bg: "bg-red-50 dark:bg-red-500/15", text: "text-red-600 dark:text-red-400", border: "border-red-200 dark:border-red-500/30" }
  }
  if (percentageUsed >= 80) {
    return { bg: "bg-orange-50 dark:bg-orange-500/15", text: "text-orange-600 dark:text-orange-400", border: "border-orange-200 dark:border-orange-500/30" }
  }
  if (percentageUsed >= 60) {
    return { bg: "bg-amber-50 dark:bg-amber-500/15", text: "text-amber-600 dark:text-amber-400", border: "border-amber-200 dark:border-amber-500/30" }
  }
  if (percentageUsed >= 40) {
    return { bg: "bg-blue-50 dark:bg-blue-500/15", text: "text-blue-600 dark:text-blue-400", border: "border-blue-200 dark:border-blue-500/30" }
  }
  return { bg: "bg-emerald-50 dark:bg-emerald-500/15", text: "text-emerald-600 dark:text-emerald-400", border: "border-emerald-200 dark:border-emerald-500/30" }
}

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

function flattenFlaggedItems(data: RequiringActionProperty[]) {
  const items: Array<{ property: RequiringActionProperty; system: FlaggedSystem }> = []
  data.forEach((property) => {
    property.flagged_systems.forEach((system) => {
      items.push({ property, system })
    })
  })
  items.sort((a, b) => {
    const aTier = a.system.alert_tier === "Tier 2" ? 0 : 1
    const bTier = b.system.alert_tier === "Tier 2" ? 0 : 1
    if (aTier !== bTier) return aTier - bTier
    return b.system.percentage_used - a.system.percentage_used
  })
  return items
}

export default function RequiringActionPage() {
  const [systemsProperty, setSystemsProperty] = useState<RequiringActionProperty | null>(null)
  const request = useRequiringAction()
  const data = request.data ?? []
  const isLoading = request.isLoading
  const error = request.error ? errorMessage(request.error) : null
  const { mutate } = request
  const [dismissingId, setDismissingId] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)

  const handleDismiss = useCallback(async (systemId: string) => {
    setDismissingId(systemId)
    try {
      await propertyAPI.dismissSystem(systemId)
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
  const totalPages = Math.ceil(items.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const displayItems = items.slice(startIndex, startIndex + ITEMS_PER_PAGE)

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page)
    }
  }

  return (
    <div className="w-full">
      {/* Single clean title with count badge */}
      <div className="flex items-center gap-3 mb-6">
        <h2
          className="text-xl md:text-2xl font-bold text-[#0C1D38] dark:text-white lg:sr-only"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          Properties Requiring Attention
        </h2>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300">
          {isLoading ? "…" : `${items.length} ${items.length === 1 ? "system" : "systems"}`}
        </span>
      </div>

      {/* Loading — Desktop */}
      {isLoading && (
        <div className="hidden md:flex md:flex-col">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={`grid grid-cols-[52px_1fr_120px_1fr_28px] items-center gap-4 py-[10px] ${
                i < 5 ? "border-b border-gray-100 dark:border-white/10" : ""
              }`}
            >
              <Skeleton className="w-[52px] h-[52px] flex-shrink-0 rounded-xl" />
              <div className="min-w-0 space-y-1.5">
                <Skeleton className="h-3.5 w-[160px] max-w-full" />
                <Skeleton className="h-3 w-[100px] max-w-full" />
              </div>
              <div className="w-[120px] flex items-center justify-center">
                <Skeleton className="h-6 w-[80px] rounded-full" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Skeleton className="h-3.5 w-[140px] max-w-full" />
                <Skeleton className="h-3 w-[90px] max-w-full" />
              </div>
              <Skeleton className="w-7 h-7 rounded-full flex-shrink-0" />
            </div>
          ))}
        </div>
      )}

      {/* Loading — Mobile */}
      {isLoading && (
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
                <Skeleton className="h-5 w-[80px] rounded-full" />
              </div>
              <div className="mt-2 space-y-1.5">
                <Skeleton className="h-3.5 w-[140px]" />
                <Skeleton className="h-3 w-[90px]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {error && !isLoading && (
        <div className="flex items-center gap-3 py-4 px-4 bg-red-50 dark:bg-red-500/15 rounded-xl border border-red-100 dark:border-red-500/30">
          <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      )}

      {/* Empty */}
      {!isLoading && !error && items.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center mb-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-sm font-semibold text-[#0C1D38] dark:text-white">No properties require action</p>
          <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5 max-w-[220px]">
            All systems are within their expected lifespan.
          </p>
        </div>
      )}

      {/* Full-width list */}
      {!isLoading && !error && items.length > 0 && (
        <>
          {/* Desktop grid */}
          <div className="hidden md:flex md:flex-col">
            {displayItems.map(({ property, system }, index) => {
              const tagStyle = getTagStyle(system.alert_tier, system.percentage_used)
              const tagLabel = getSystemLabel(system.system_type)
              const isDismissing = dismissingId === system.system_id

              return (
                <div
                  key={system.system_id}
                  className={`group grid grid-cols-[52px_1fr_120px_1fr_28px] items-center gap-4 py-[10px] ${
                    index < displayItems.length - 1 ? "border-b border-gray-100 dark:border-white/10" : ""
                  } hover:bg-orange-50/60 dark:hover:bg-white/5 transition-colors`}
                >
                  <div className="relative w-[52px] h-[52px] flex-shrink-0 rounded-xl overflow-hidden bg-gray-200 dark:bg-white/10">
                    <Image
                      src="/property-default-v2.png"
                      alt={property.property_name}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0C1D38] dark:text-white truncate" style={{ fontFamily: "Manrope, sans-serif" }}>
                      {property.address || property.property_name}
                    </h3>
                    <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5 truncate" style={{ fontFamily: "Manrope, sans-serif" }}>
                      {property.location}
                    </p>
                    <button className="property-link" onClick={() => setSystemsProperty(property)}>View systems</button>
                  </div>
                  <div className="w-[120px] flex items-center justify-center">
                    <span
                      className={`inline-flex items-center gap-2 px-3 py-1 text-[11px] font-bold rounded-full border ${tagStyle.bg} ${tagStyle.text} ${tagStyle.border} whitespace-nowrap`}
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      <SystemIcon system={system} />{tagLabel}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0C1D38] dark:text-white truncate" style={{ fontFamily: "Manrope, sans-serif" }}>
                      {system.action_label}
                    </p>
                    <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5 truncate" style={{ fontFamily: "Manrope, sans-serif" }}>
                      {system.timeframe}
                    </p>
                  </div>
                  <button
                    onClick={() => handleDismiss(system.system_id)}
                    disabled={isDismissing}
                    className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-200 dark:hover:bg-white/10 text-gray-400 dark:text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors flex-shrink-0 disabled:opacity-50"
                    title="Dismiss"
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

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {displayItems.map(({ property, system }) => {
              const tagStyle = getTagStyle(system.alert_tier, system.percentage_used)
              const tagLabel = getSystemLabel(system.system_type)
              const isDismissing = dismissingId === system.system_id

              return (
                <div
                  key={system.system_id}
                  className="p-4 rounded-2xl border border-gray-100 dark:border-white/10 bg-white dark:bg-[#1a1a1a]"
                >
                  {/* Top row: image + address + dismiss */}
                  <div className="flex items-start gap-3">
                    <div className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden bg-gray-200 dark:bg-white/10">
                      <Image
                        src="/property-default-v2.png"
                        alt={property.property_name}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-[#0C1D38] dark:text-white truncate" style={{ fontFamily: "Manrope, sans-serif" }}>
                        {property.address || property.property_name}
                      </h3>
                      <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5 truncate" style={{ fontFamily: "Manrope, sans-serif" }}>
                        {property.location}
                      </p>
                      <button className="property-link" onClick={() => setSystemsProperty(property)}>View systems</button>
                    </div>
                    <button
                      onClick={() => handleDismiss(system.system_id)}
                      disabled={isDismissing}
                      className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors flex-shrink-0 disabled:opacity-50"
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
                      className={`inline-flex items-center gap-2 px-3 py-1 text-[11px] font-bold rounded-full border ${tagStyle.bg} ${tagStyle.text} ${tagStyle.border} whitespace-nowrap`}
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      <SystemIcon system={system} />{tagLabel}
                    </span>
                  </div>

                  {/* Action label + timeframe */}
                  <p className="mt-2 text-sm font-semibold text-[#0C1D38] dark:text-white" style={{ fontFamily: "Manrope, sans-serif" }}>
                    {system.action_label}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5" style={{ fontFamily: "Manrope, sans-serif" }}>
                    {system.timeframe}
                  </p>
                </div>
              )
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6 pt-4 border-t border-gray-100 dark:border-white/10">
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 dark:border-white/10 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  onClick={() => goToPage(page)}
                  className={`w-8 h-8 text-sm font-medium rounded-lg transition-colors ${
                    page === currentPage
                      ? "bg-orange-500 text-white"
                      : "border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 text-gray-600 dark:text-gray-300"
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 dark:border-white/10 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    {systemsProperty && <SystemsModal property={{ id: systemsProperty.property_id, client: systemsProperty.client_name, address: [systemsProperty.address, systemsProperty.location].filter(Boolean).join(", ") }} onClose={() => setSystemsProperty(null)} onChanged={request.refresh} />}
    </div>
  )
}
