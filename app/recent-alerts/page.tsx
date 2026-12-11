"use client"

import React, { useState } from "react"
import { AlertTriangle, Check } from "lucide-react"
import { errorMessage, useScheduledAlerts } from "@/lib/dashboard-data"
import { AlertDetailModal } from "@/components/touchpoints/alert-detail-modal"
import { AlertsTable } from "@/components/touchpoints/alerts-table"
import { Skeleton } from "@/components/ui/skeleton"

const ITEMS_PER_PAGE = 15

export default function RecentAlertsPage() {
  const request = useScheduledAlerts()
  const alerts = request.data ?? []
  const isLoading = request.isLoading
  const error = request.error ? errorMessage(request.error) : null
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null)

  const totalPages = Math.ceil(alerts.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const displayAlerts = alerts.slice(startIndex, startIndex + ITEMS_PER_PAGE)

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page)
    }
  }

  return (
    <div className="w-full">
      {/* Count (the page title is in the shared header) */}
      <div className="flex items-center gap-3 mb-6">
        <h2
          className="text-xl md:text-2xl font-bold text-[#0C1D38] dark:text-white lg:sr-only"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          Property Alerts
        </h2>
        {isLoading ? (
          <Skeleton className="h-5 w-24 rounded-full" />
        ) : (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300">
            {alerts.length} {alerts.length === 1 ? "alert" : "alerts"}
          </span>
        )}
      </div>

      {/* Error */}
      {error && !isLoading && (
        <div className="flex items-center gap-3 py-4 px-4 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-100 dark:border-red-500/30">
          <AlertTriangle className="w-5 h-5 text-red-500 dark:text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          <button type="button" onClick={() => void request.refresh()} className="ml-auto text-sm font-semibold text-red-700 dark:text-red-300 underline underline-offset-2">Retry</button>
        </div>
      )}

      {/* Empty */}
      {!isLoading && !error && alerts.length === 0 && (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center mb-2">
            <Check className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
          </div>
          <p className="text-sm font-semibold text-[#0C1D38] dark:text-white">No scheduled alerts</p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-[220px]">
            All alerts have been sent or resolved.
          </p>
        </div>
      )}

      {(isLoading || (!error && alerts.length > 0)) && (
        <div className="rounded-2xl bg-white dark:bg-[#1a1a1a] border border-gray-100 dark:border-white/10 p-2 lg:p-3">
          <AlertsTable alerts={displayAlerts} isLoading={isLoading} onOpen={setSelectedMessageId} />
        </div>
      )}

      {/* Pagination */}
      {!isLoading && !error && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6 pt-4 border-t border-gray-100 dark:border-white/10">
          <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">Previous</button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <button key={page} onClick={() => goToPage(page)} aria-current={page === currentPage ? "page" : undefined} className={`w-8 h-8 text-sm font-medium rounded-lg transition-colors ${page === currentPage ? "bg-orange-500 text-white" : "border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 text-gray-600 dark:text-gray-300"}`}>{page}</button>
          ))}
          <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">Next</button>
        </div>
      )}

      <AlertDetailModal
        messageId={selectedMessageId}
        open={selectedMessageId !== null}
        onClose={() => setSelectedMessageId(null)}
      />
    </div>
  )
}
