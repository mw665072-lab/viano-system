"use client"
import {
  deniedCapability,
  FeatureAccessNotice,
  isAccessDenied,
  LockedFeatureNotice,
  shouldRequestPaidData,
  useCapabilities,
  useFeatureAccess,
} from "@/components/billing/capabilities"

import React, { useState } from "react"
import { TrendingUp } from "lucide-react"
import Image from "next/image"
import type { PropertyOpportunitiesResponse, PropertyOpportunityItem } from "@/lib/api"
import { errorMessage, useOpportunities } from "@/lib/dashboard-data"
import type { SharedRequest } from "@/lib/shared-request"
import { Skeleton } from "@/components/ui/skeleton"

const ITEMS_PER_PAGE = 15

export default function TopAppreciatingPropertiesPage() {
  const access = useFeatureAccess("property_valuation")
  const { refresh: refreshAccess } = useCapabilities()
  // Started alongside the access check, not after it.
  const request = useOpportunities(shouldRequestPaidData(access))

  if (access === "locked" || access === "unavailable") return <FeatureAccessNotice feature="property_valuation" />
  if (isAccessDenied(request.error)) {
    return (
      <LockedFeatureNotice
        capability={deniedCapability("property_valuation", request.error)}
        onPlanChanged={() => { refreshAccess(); void request.refresh() }}
      />
    )
  }
  // While access is unknown (first visit only) the page shows the same skeleton as loading data.
  return <TopAppreciatingPropertiesPageContent request={request} accessPending={access === "unknown"} />
}

function TopAppreciatingPropertiesPageContent({
  request,
  accessPending,
}: {
  request: SharedRequest<PropertyOpportunitiesResponse>
  accessPending: boolean
}) {
  const properties: PropertyOpportunityItem[] = request.data?.properties ?? []
  const isLoading = accessPending || request.isLoading
  const error = request.error ? errorMessage(request.error) : null
  const fetchData = () => { void request.refresh() }
  const [currentPage, setCurrentPage] = useState(1)

  const totalPages = Math.ceil(properties.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const displayItems = properties.slice(startIndex, startIndex + ITEMS_PER_PAGE)

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page)
    }
  }

  return (
    <div className="w-full" aria-busy={isLoading}>
      {isLoading && <span role="status" className="sr-only">Loading top appreciating properties</span>}
      {/* Single clean title with count badge */}
      <div className="flex items-center gap-3 mb-6">
        <h2
          className="text-xl md:text-2xl font-bold text-[#0C1D38] dark:text-white lg:sr-only"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          Top Appreciating Properties
        </h2>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300">
          {isLoading ? "…" : `${properties.length} ${properties.length === 1 ? "property" : "properties"}`}
        </span>
      </div>

      {/* Loading — Desktop */}
      {isLoading && (
        <div className="hidden md:flex md:flex-col">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={`grid grid-cols-[52px_52px_1fr_1fr_20px] items-center gap-4 py-[10px] ${
                i < 5 ? "border-b border-gray-100 dark:border-white/10" : ""
              }`}
            >
              {/* Rank Badge */}
              <div className="w-[52px] flex items-center justify-center">
                <Skeleton className="w-8 h-8 rounded-full flex-shrink-0" />
              </div>

              {/* Property Image */}
              <Skeleton className="w-[52px] h-[52px] flex-shrink-0 rounded-xl" />

              {/* Address + Location */}
              <div className="min-w-0 space-y-1.5">
                <Skeleton className="h-3.5 w-[170px] max-w-full" />
                <Skeleton className="h-3 w-[120px] max-w-full" />
              </div>

              {/* Estimated Gain */}
              <div className="min-w-0 flex flex-col items-end gap-1.5">
                <Skeleton className="h-3.5 w-[80px]" />
                <Skeleton className="h-2.5 w-[50px]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Loading — Mobile */}
      {isLoading && (
        <div className="md:hidden space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="p-4 rounded-2xl border border-gray-100 dark:border-white/10 bg-white dark:bg-[#1a1a1a]">
              <div className="flex items-center gap-3">
                <Skeleton className="w-8 h-8 rounded-full flex-shrink-0" />
                <Skeleton className="w-12 h-12 rounded-lg flex-shrink-0" />
                <div className="flex-1 min-w-0 space-y-1.5">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-100 dark:border-white/10 flex items-center justify-between">
                <Skeleton className="h-3 w-[60px]" />
                <Skeleton className="h-4 w-[80px]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error */}
      {!isLoading && error && (
        <div className="py-8 text-center">
          <p className="text-sm text-red-500">{error}</p>
          <button
            onClick={fetchData}
            className="mt-2 text-sm text-orange-500 hover:text-orange-600 font-medium"
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty */}
      {!isLoading && !error && properties.length === 0 && (
        <div className="py-8 text-center">
          <p className="text-sm text-gray-400 dark:text-gray-400">No appreciating properties found</p>
        </div>
      )}

      {/* Full-width list */}
      {!isLoading && !error && displayItems.length > 0 && (
        <>
          {/* Desktop grid */}
          <div className="hidden md:flex md:flex-col">
            {displayItems.map((property, index) => (
              <div
                key={property.property_id}
                className={`group grid grid-cols-[52px_52px_1fr_1fr_20px] items-center gap-4 py-[10px] ${
                  index < displayItems.length - 1 ? "border-b border-gray-100 dark:border-white/10" : ""
                } hover:bg-emerald-50/60 dark:hover:bg-white/5 transition-colors`}
              >
                {/* Rank Badge */}
                <div className="w-[52px] flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0">
                    <span
                      className="text-sm font-bold text-white"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      {startIndex + index + 1}
                    </span>
                  </div>
                </div>

                {/* Property Image */}
                <div className="relative w-[52px] h-[52px] flex-shrink-0 rounded-xl overflow-hidden bg-gray-200 dark:bg-white/10">
                  <Image
                    src="/property-default-v2.png"
                    alt={property.address}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </div>

                {/* Address + Location + Bought Date */}
                <div className="min-w-0">
                  <h3
                    className="text-sm font-bold text-[#0C1D38] dark:text-white truncate"
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    {property.address}
                  </h3>
                  <p
                    className="text-xs text-gray-400 mt-0.5 truncate"
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    {property.location} · Bought {property.last_sale_date}
                  </p>
                </div>

                {/* Estimated Gain */}
                <div className="min-w-0 text-right">
                  <p
                    className="text-sm font-bold text-emerald-600 truncate"
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    +{property.formatted_gain}
                  </p>
                  <p
                    className="text-[10px] uppercase text-gray-400 tracking-wide mt-0.5"
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    Est. Gain
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {displayItems.map((property, index) => (
              <div
                key={property.property_id}
                className="p-4 rounded-2xl border border-gray-100 dark:border-white/10 bg-white dark:bg-[#1a1a1a]"
              >
                {/* Top row: rank + image + address */}
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0">
                    <span
                      className="text-sm font-bold text-white"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      {startIndex + index + 1}
                    </span>
                  </div>
                  <div className="relative w-12 h-12 flex-shrink-0 rounded-lg overflow-hidden bg-gray-200 dark:bg-white/10">
                    <Image
                      src="/property-default-v2.png"
                      alt={property.address}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3
                      className="text-sm font-bold text-[#0C1D38] dark:text-white truncate"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      {property.address}
                    </h3>
                    <p
                      className="text-xs text-gray-400 mt-0.5 truncate"
                      style={{ fontFamily: "Manrope, sans-serif" }}
                    >
                      {property.location} · Bought {property.last_sale_date}
                    </p>
                  </div>
                </div>

                {/* Estimated gain */}
                <div className="mt-3 pt-3 border-t border-gray-100 dark:border-white/10 flex items-center justify-between">
                  <span
                    className="text-[11px] uppercase text-gray-400 tracking-wide"
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    Est. Gain
                  </span>
                  <span
                    className="text-base font-bold text-emerald-600 dark:text-emerald-400"
                    style={{ fontFamily: "Manrope, sans-serif" }}
                  >
                    +{property.formatted_gain}
                  </span>
                </div>
              </div>
            ))}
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
                      ? "bg-emerald-500 text-white"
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
    </div>
  )
}
