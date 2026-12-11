"use client"

import React, { useState } from "react"
import Image from "next/image"
import { Check, ThumbsDown, ThumbsUp } from "lucide-react"
import type { ScheduledAlert } from "@/lib/api"
import { Skeleton } from "@/components/ui/skeleton"

const FONT = { fontFamily: "Manrope, sans-serif" }

const PRIORITY_STYLES: Record<number, { bg: string; text: string; border: string; label: string }> = {
  3: { bg: "bg-emerald-50 dark:bg-emerald-500/15", text: "text-emerald-700 dark:text-emerald-400", border: "border-emerald-200 dark:border-emerald-500/30", label: "Low" },
  2: { bg: "bg-orange-50 dark:bg-orange-500/15", text: "text-orange-700 dark:text-orange-400", border: "border-orange-200 dark:border-orange-500/30", label: "Medium" },
  1: { bg: "bg-red-50 dark:bg-red-500/15", text: "text-red-700 dark:text-red-400", border: "border-red-200 dark:border-red-500/30", label: "High" },
}

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  scheduled_twilio: { bg: "bg-orange-50 dark:bg-orange-500/15", text: "text-orange-700 dark:text-orange-400", label: "Sent" },
  sent: { bg: "bg-blue-50 dark:bg-blue-500/15", text: "text-blue-700 dark:text-blue-300", label: "Sent" },
  completed: { bg: "bg-gray-100 dark:bg-white/10", text: "text-gray-600 dark:text-gray-300", label: "Completed" },
}

const priorityStyle = (priority: number) => PRIORITY_STYLES[priority] || PRIORITY_STYLES[1]
const statusStyle = (status: string) => STATUS_STYLES[status] || STATUS_STYLES.scheduled_twilio

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/**
 * Fixed widths for the short columns; Property and Alert share what's left and wrap. Cells are
 * padded 12px each side, so columns are always at least 24px apart.
 */
const COLUMNS = [
  { label: "Property", width: undefined },
  { label: "Alert Type", width: undefined },
  { label: "Priority", width: "w-[88px]" },
  { label: "Date", width: "w-[116px]" },
  { label: "Status", width: "w-[108px]" },
  { label: "Feedback", width: "w-[132px]" },
] as const

const CELL = "px-3 py-[10px] align-middle"

type Feedback = Record<string, "yes" | "no">

function FeedbackButtons({ id, feedback, onFeedback, compact }: { id: string; feedback: Feedback; onFeedback: (id: string, value: "yes" | "no") => void; compact?: boolean }) {
  if (feedback[id]) {
    return (
      <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
        <Check className="w-4 h-4" />
        <span className="text-xs font-medium" style={FONT}>{compact ? "Thanks!" : "Thanks for your feedback!"}</span>
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={(e) => { e.stopPropagation(); onFeedback(id, "yes") }} aria-label="Helpful" className="w-8 h-8 flex items-center justify-center rounded-lg text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors">
        <ThumbsUp className="w-4 h-4" />
      </button>
      <button type="button" onClick={(e) => { e.stopPropagation(); onFeedback(id, "no") }} aria-label="Not helpful" className="w-8 h-8 flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 hover:bg-red-100 dark:hover:bg-red-500/20 transition-colors">
        <ThumbsDown className="w-4 h-4" />
      </button>
    </div>
  )
}

interface AlertsTableProps {
  alerts: ScheduledAlert[]
  isLoading?: boolean
  /** Skeleton rows while loading. */
  skeletonRows?: number
  onOpen: (messageId: string) => void
}

/**
 * Property alerts: a table from 1024px up (scrolling sideways inside its card if the card is
 * narrower than the table), stacked cards below that.
 */
export function AlertsTable({ alerts, isLoading = false, skeletonRows = 6, onOpen }: AlertsTableProps) {
  const [feedback, setFeedback] = useState<Feedback>({})
  const handleFeedback = (id: string, value: "yes" | "no") => setFeedback((prev) => ({ ...prev, [id]: value }))
  const rows = isLoading ? [] : alerts

  return (
    <>
      {/* Desktop table */}
      <div className="hidden lg:block overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed border-collapse">
          <colgroup>
            {COLUMNS.map((col) => <col key={col.label} className={col.width} />)}
          </colgroup>
          <thead>
            <tr className="border-b border-gray-100 dark:border-white/10">
              {COLUMNS.map((col) => (
                <th key={col.label} scope="col" className="px-3 pb-3 pt-2 text-left text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400 font-semibold" style={FONT}>
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && Array.from({ length: skeletonRows }).map((_, i) => (
              <tr key={i} className="border-b border-gray-50 dark:border-white/10 last:border-0">
                <td className={CELL}>
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-[52px] h-[52px] flex-none rounded-xl" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-4/5" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  </div>
                </td>
                <td className={CELL}>
                  <div className="space-y-1.5">
                    <Skeleton className="h-3.5 w-4/5" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </td>
                <td className={CELL}><Skeleton className="h-6 w-[56px] rounded-lg" /></td>
                <td className={CELL}><Skeleton className="h-3.5 w-[80px]" /></td>
                <td className={CELL}><Skeleton className="h-6 w-[64px] rounded-lg" /></td>
                <td className={CELL}>
                  <div className="flex flex-col items-start gap-1.5">
                    <Skeleton className="h-3 w-[80px]" />
                    <div className="flex items-center gap-2">
                      <Skeleton className="w-8 h-8 rounded-lg" />
                      <Skeleton className="w-8 h-8 rounded-lg" />
                    </div>
                  </div>
                </td>
              </tr>
            ))}
            {rows.map((alert) => {
              const priority = priorityStyle(alert.priority)
              const status = statusStyle(alert.status)
              return (
                <tr
                  key={alert.message_id}
                  onClick={() => onOpen(alert.message_id)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(alert.message_id) } }}
                  tabIndex={0}
                  aria-label={`${alert.alert_type} — ${alert.property_address}`}
                  className="group cursor-pointer border-b border-gray-50 dark:border-white/10 last:border-0 hover:bg-gray-50/60 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#E8730A] transition-colors"
                >
                  <td className={CELL}>
                    <div className="flex items-center gap-3">
                      <div className="relative w-[52px] h-[52px] flex-none rounded-xl overflow-hidden bg-gray-200 dark:bg-white/10">
                        <Image src="/property-default-v2.png" alt="" fill sizes="52px" className="object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#0C1D38] dark:text-white break-words" style={FONT}>{alert.property_address}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 break-words" style={FONT}>{alert.client_name}</p>
                      </div>
                    </div>
                  </td>
                  <td className={CELL}>
                    <p className="text-sm font-medium text-[#0C1D38] dark:text-white break-words" style={FONT}>{alert.alert_type}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 break-words" style={FONT}>{alert.trigger}</p>
                  </td>
                  <td className={CELL}>
                    <span className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-lg border ${priority.bg} ${priority.text} ${priority.border}`}>{priority.label}</span>
                  </td>
                  <td className={CELL}>
                    <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap" style={FONT}>{formatDate(alert.scheduled_for)}</p>
                  </td>
                  <td className={CELL}>
                    <span className={`inline-flex items-center px-2.5 py-1 text-xs font-semibold rounded-lg ${status.bg} ${status.text}`}>{status.label}</span>
                  </td>
                  <td className={CELL}>
                    <div className="flex flex-col items-start gap-1.5">
                      <span className="text-xs text-gray-500 dark:text-gray-400" style={FONT}>Was this helpful?</span>
                      <FeedbackButtons id={alert.message_id} feedback={feedback} onFeedback={handleFeedback} compact />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Stacked cards below 1024px */}
      <div className="lg:hidden space-y-3 mt-3">
        {isLoading && Array.from({ length: Math.min(skeletonRows, 4) }).map((_, i) => (
          <div key={i} className="p-4 rounded-2xl border border-gray-100 dark:border-white/10">
            <div className="flex items-start gap-3">
              <Skeleton className="w-12 h-12 flex-none rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Skeleton className="h-5 w-[48px] rounded-md" />
              <Skeleton className="h-5 w-[56px] rounded-md" />
              <Skeleton className="h-3 w-[70px]" />
            </div>
            <div className="mt-2 space-y-1.5">
              <Skeleton className="h-3.5 w-[120px]" />
              <Skeleton className="h-3 w-[80px]" />
            </div>
          </div>
        ))}
        {rows.map((alert) => {
          const priority = priorityStyle(alert.priority)
          const status = statusStyle(alert.status)
          return (
            <div
              key={alert.message_id}
              role="button"
              tabIndex={0}
              onClick={() => onOpen(alert.message_id)}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onOpen(alert.message_id) } }}
              className="p-4 rounded-2xl border border-gray-100 dark:border-white/10 hover:border-gray-200 dark:hover:border-white/20 transition-all bg-white dark:bg-[#1a1a1a] cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-start gap-3">
                <div className="relative w-12 h-12 flex-none rounded-lg overflow-hidden bg-gray-200 dark:bg-white/10">
                  <Image src="/property-default-v2.png" alt="" fill sizes="48px" className="object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#0C1D38] dark:text-white break-words" style={FONT}>{alert.property_address}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400" style={FONT}>{alert.client_name}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md border ${priority.bg} ${priority.text} ${priority.border}`}>{priority.label}</span>
                <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-md ${status.bg} ${status.text}`}>{status.label}</span>
                <span className="text-[11px] text-gray-500 dark:text-gray-400" style={FONT}>{formatDate(alert.scheduled_for)}</span>
              </div>
              <p className="mt-2 text-sm font-medium text-[#0C1D38] dark:text-white break-words" style={FONT}>{alert.alert_type}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 break-words" style={FONT}>{alert.trigger}</p>
              <div className="mt-3 flex items-center gap-2">
                {!feedback[alert.message_id] && <span className="text-xs text-gray-500 dark:text-gray-400" style={FONT}>Was this helpful?</span>}
                <FeedbackButtons id={alert.message_id} feedback={feedback} onFeedback={handleFeedback} />
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

export default AlertsTable
