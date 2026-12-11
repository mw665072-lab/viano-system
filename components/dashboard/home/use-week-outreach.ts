"use client"

import { useCallback, useMemo, useState } from "react"
import { useOutreachContacted, useOutreachMonth } from "@/lib/dashboard-data"
import { buildWeek, monthsForWeek, sentThisWeek, type WeekMessage } from "@/lib/dashboard-view"
import { todayISO } from "@/lib/outreach-dates"

/** The message's card in Messages (the card opens from `?item=`). */
export function messageHref(message: Pick<WeekMessage, "month" | "id">): string {
  return `/messages?month=${encodeURIComponent(message.month)}&item=${encodeURIComponent(message.id)}`
}

/**
 * This week's outreach, from the monthly message queue: the current month's scheduled and carried-over
 * (overdue) messages, plus next month's when the week runs into it. "Sent" counts updates marked
 * contacted in the last seven days (the contacted feed); a failed contacted read only hides the bar.
 */
export function useWeekOutreach() {
  const [today] = useState(todayISO)
  const months = monthsForWeek(today)
  const current = useOutreachMonth()
  const nextMonth = months[1] ?? null
  const next = useOutreachMonth(nextMonth, nextMonth !== null)
  const contacted = useOutreachContacted()

  const messages = useMemo<WeekMessage[]>(() => {
    if (!current.data) return []
    const month = current.data.month
    return buildWeek(
      [
        { month, items: current.data.overdue_items },
        { month, items: current.data.items },
        ...(next.data && next.data.month !== month ? [{ month: next.data.month, items: next.data.items }] : []),
      ],
      today,
    )
  }, [current.data, next.data, today])

  const { refresh: refreshCurrent } = current
  const { refresh: refreshNext } = next
  const { refresh: refreshContacted } = contacted
  const retry = useCallback(() => {
    void refreshCurrent()
    if (nextMonth) void refreshNext()
    void refreshContacted()
  }, [refreshCurrent, refreshNext, refreshContacted, nextMonth])

  const overdue = messages.filter(message => message.overdue).length
  const sent = contacted.data ? sentThisWeek(contacted.data.items, today) : null

  return {
    today,
    messages,
    overdue,
    /** Marked sent in the last seven days; null when unknown. */
    sent,
    isLoading: current.isLoading || (nextMonth !== null && next.isLoading),
    failed: Boolean(current.error || (nextMonth !== null && next.error)),
    retry,
  }
}
