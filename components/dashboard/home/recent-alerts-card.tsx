"use client"

import { useState } from "react"
import { ThumbsUp } from "lucide-react"
import { AlertDetailModal } from "@/components/touchpoints/alert-detail-modal"
import { useScheduledAlerts } from "@/lib/dashboard-data"
import { priorityChip, recentAlerts } from "@/lib/dashboard-view"
import { CardError, Chip, CountChip, DashCard, FOCUS_RING, LoadingLabel, Skeleton, ViewAllLink } from "./ui"

const SHOWN = 3
const COLUMNS = ["Property", "Alert", "Priority", "Sent", "Helpful?"]
const CELL = "px-3 py-4 align-middle"

function formatSent(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

/**
 * The three most recent alerts from GET /api/property/scheduled-alerts. "Helpful?" is the same
 * thumbs-up feedback the alerts table has: kept on this page only (there is no feedback endpoint).
 */
export function RecentAlertsCard({ className = "" }: { className?: string }) {
  const request = useScheduledAlerts()
  const alerts = recentAlerts(request.data, SHOWN)
  const [helpful, setHelpful] = useState<Record<string, boolean>>({})
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <DashCard aria-labelledby="alerts-title" className={className}>
      <div className="flex items-center gap-3">
        <h2 id="alerts-title" className="text-[17px] font-extrabold leading-6 text-ink">Recently sent alerts</h2>
        {request.data && <CountChip count={request.data.length} noun={request.data.length === 1 ? "alert" : "alerts"} />}
        <span className="ml-auto"><ViewAllLink href="/recent-alerts" describedBy="alerts-title" /></span>
      </div>

      {request.error && !request.isLoading ? (
        <CardError onRetry={() => { void request.refresh() }} className="mt-4" />
      ) : !request.isLoading && alerts.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-note px-4 py-4 text-sm text-ink-muted">No alerts sent yet.</p>
      ) : (
        // The table keeps its columns and scrolls sideways inside the card when the card is narrower.
        <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Recently sent alerts table">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-surface-border">
                {COLUMNS.map(column => (
                  <th key={column} scope="col" className="px-3 pb-3 text-[12px] font-bold uppercase tracking-[0.08em] text-ink-muted">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border" aria-busy={request.isLoading}>
              {request.isLoading &&
                Array.from({ length: SHOWN }).map((_, index) => (
                  <tr key={index}>
                    <td className={CELL}>
                      {index === 0 && <LoadingLabel>recent alerts</LoadingLabel>}
                      <Skeleton className="h-4 w-40" /><Skeleton className="mt-1.5 h-3 w-24" />
                    </td>
                    <td className={CELL}><Skeleton className="h-4 w-44" /><Skeleton className="mt-1.5 h-3 w-32" /></td>
                    <td className={CELL}><Skeleton className="h-6 w-16 rounded-full" /></td>
                    <td className={CELL}><Skeleton className="h-4 w-24" /></td>
                    <td className={CELL}><Skeleton className="h-8 w-10 rounded-[12px]" /></td>
                  </tr>
                ))}
              {!request.isLoading &&
                alerts.map(alert => {
                  const priority = priorityChip(alert.priority)
                  const isHelpful = Boolean(helpful[alert.message_id])
                  return (
                    <tr key={alert.message_id}>
                      <td className={CELL}>
                        <p className="max-w-[260px] truncate text-sm font-bold text-ink" title={alert.property_address}>{alert.property_address}</p>
                        <p className="truncate text-[13px] text-ink-muted">{alert.client_name}</p>
                      </td>
                      <td className={CELL}>
                        <button
                          type="button"
                          onClick={() => setOpenId(alert.message_id)}
                          className={`rounded-sm text-left text-sm font-semibold text-ink hover:underline underline-offset-2 ${FOCUS_RING}`}
                        >
                          {alert.alert_type}
                        </button>
                        {/* The API has the type (the title) and the trigger (the reason): no separate type line. */}
                        {alert.trigger && <p className="text-[13px] text-ink-muted">{alert.trigger}</p>}
                      </td>
                      <td className={CELL}>
                        <Chip tone={priority.tone}>{priority.label}<span className="sr-only"> priority</span></Chip>
                      </td>
                      <td className={`${CELL} whitespace-nowrap text-sm text-ink-body`}>{formatSent(alert.scheduled_for)}</td>
                      <td className={CELL}>
                        <button
                          type="button"
                          aria-label="Helpful"
                          aria-pressed={isHelpful}
                          title={isHelpful ? "Marked helpful" : "Mark as helpful"}
                          onClick={() => setHelpful(current => ({ ...current, [alert.message_id]: !current[alert.message_id] }))}
                          className={`inline-flex h-8 w-10 items-center justify-center rounded-[12px] border transition-colors ${FOCUS_RING} ${
                            isHelpful
                              ? "border-success bg-chip-green text-chip-green-ink"
                              : "border-control-border bg-control text-ink-muted hover:bg-control-hover"
                          }`}
                        >
                          <ThumbsUp className="h-4 w-4" aria-hidden="true" fill={isHelpful ? "currentColor" : "none"} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      )}

      <AlertDetailModal messageId={openId} open={openId !== null} onClose={() => setOpenId(null)} />
    </DashCard>
  )
}
