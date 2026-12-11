"use client"

import React, { useState } from "react"
import { AlertTriangle, ArrowRight, Check } from "lucide-react"
import Link from "next/link"
import { errorMessage, useScheduledAlerts } from "@/lib/dashboard-data"
import { AlertDetailModal } from "@/components/touchpoints/alert-detail-modal"
import { AlertsTable } from "@/components/touchpoints/alerts-table"

export function RecentPropertyAlerts() {
  const request = useScheduledAlerts()
  const alerts = request.data ?? []
  const isLoading = request.isLoading
  const error = request.error ? errorMessage(request.error) : null
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null)

  const displayAlerts = alerts.slice(0, 3)

  return (
    <div className="bg-white dark:bg-[#1a1a1a] dark:border dark:border-white/10 w-full rounded-[32px] p-4 md:p-6 lg:p-[32px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 pb-3 md:pb-4 mb-0 border-b border-gray-100 dark:border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <AlertTriangle className="w-5 h-5 md:w-6 md:h-6 text-[#6E6355] dark:text-gray-300 flex-shrink-0" />
          <h2
            className="text-sm md:text-base font-bold uppercase tracking-wide text-[#6E6355] dark:text-gray-300"
            style={{ fontFamily: "Manrope, sans-serif" }}
          >
            Recent Property Alerts
          </h2>
        </div>
        <Link
          href="/recent-alerts"
          className="inline-flex items-center gap-2 bg-[#F9F9F7] dark:bg-white/5 border border-[#F3F4F4] dark:border-white/10 rounded-xl px-4 py-2 text-sm font-semibold text-[#1F1F1F] dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
          style={{ fontFamily: "Manrope, sans-serif" }}
        >
          View All
          <ArrowRight className="w-4 h-4 text-[#1F1F1F] dark:text-gray-200" />
        </Link>
      </div>

      {/* Error State */}
      {error && !isLoading && (
        <div className="mt-3 flex items-center gap-3 py-4 px-4 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-100 dark:border-red-500/30">
          <AlertTriangle className="w-5 h-5 text-red-500 dark:text-red-400 flex-shrink-0" />
          <p className="text-sm text-red-600 dark:text-red-400" style={{ fontFamily: "Manrope, sans-serif" }}>
            {error}
          </p>
          <button type="button" onClick={() => void request.refresh()} className="ml-auto text-sm font-semibold text-red-700 dark:text-red-300 underline underline-offset-2">Retry</button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && alerts.length === 0 && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center mb-4">
            <Check className="w-7 h-7 text-emerald-500" />
          </div>
          <p className="text-base font-semibold text-[#0C1D38] dark:text-white" style={{ fontFamily: "Manrope, sans-serif" }}>
            No scheduled alerts
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-[280px]" style={{ fontFamily: "Manrope, sans-serif" }}>
            All alerts have been sent or resolved. New alerts will appear here when scheduled.
          </p>
        </div>
      )}

      {(isLoading || (!error && alerts.length > 0)) && (
        <AlertsTable alerts={displayAlerts} isLoading={isLoading} skeletonRows={3} onOpen={setSelectedMessageId} />
      )}

      <AlertDetailModal
        messageId={selectedMessageId}
        open={selectedMessageId !== null}
        onClose={() => setSelectedMessageId(null)}
      />
    </div>
  )
}

export default RecentPropertyAlerts
