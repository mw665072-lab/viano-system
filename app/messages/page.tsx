"use client"

import Link from "next/link"
import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  outreachAPI,
  type OutreachMonthResponse,
  type OutreachPropertyMonthResponse,
} from "@/lib/api"
import { isValidMonth } from "@/lib/outreach-dates"
import { useKeyedRequest } from "@/lib/use-keyed-request"
import { MessageCard } from "@/components/messages/message-card"
import { MonthlyTimeline } from "@/components/messages/monthly-timeline"
import { PropertyQueueList } from "@/components/messages/property-queue-list"
import { PropertyUpdatesPanel } from "@/components/messages/property-updates-panel"
import { useItemParam, useUrlParam } from "@/components/messages/use-item-param"

/**
 * Messages: /messages?month=YYYY-MM[&property={id}][&item={itemId}].
 *
 * The month URL is the monthly SMS link's target, so the path and `month` parameter must stay
 * exactly this. Without `month` the server picks the current month (Eastern) and the URL is
 * rewritten to carry it. Laid out like Manage Properties: the property list fills the width; picking
 * a property narrows it and opens that property's updates beside it (a full-screen overlay on
 * phones); an update opens its card on top.
 */
function MessagesQueue() {
  const [view, setView] = useState<"timeline" | "properties">("timeline")
  const router = useRouter()
  const searchParams = useSearchParams()
  const monthParam = searchParams.get("month")
  const { value: propertyId, open: openProperty, close: closeProperty } = useUrlParam("property")
  const { itemId, openItem, closeItem } = useItemParam()

  // Month summary (pure DB read).
  const monthFetcher = useCallback(() => outreachAPI.getMonth(monthParam || undefined), [monthParam])
  const monthReq = useKeyedRequest<OutreachMonthResponse>(monthParam ?? "", monthFetcher, (d) => d.month)

  // First load without ?month=: put the server's month in the URL, keeping property/item.
  useEffect(() => {
    if (!monthParam && monthReq.data?.month) {
      const next = new URLSearchParams(searchParams.toString())
      next.set("month", monthReq.data.month)
      router.replace(`/messages?${next.toString()}`, { scroll: false })
    }
  }, [monthParam, monthReq.data?.month, searchParams, router])

  const month = monthReq.data?.month ?? (isValidMonth(monthParam) ? monthParam : null)

  // The selected property's updates for the month (pure DB read), once the month is known.
  const propertyFetcher = useCallback(
    () => outreachAPI.getPropertyMonth(propertyId ?? "", month ?? undefined),
    [propertyId, month],
  )
  const propertyReq = useKeyedRequest<OutreachPropertyMonthResponse>(
    propertyId && month ? `${propertyId}|${month}` : null,
    propertyFetcher,
  )

  const { refresh: refreshMonth } = monthReq
  const { refresh: refreshProperty } = propertyReq
  const handleChanged = useCallback(() => {
    refreshMonth()
    refreshProperty()
  }, [refreshMonth, refreshProperty])

  const selectedRow = monthReq.data?.properties.find((p) => p.property_id === propertyId) ?? null
  const fallback = selectedRow ? { address: selectedRow.address, homeowner: selectedRow.homeowner } : null

  // Overdue / New for the open card, from the list that flagged them.
  const openFlags = useMemo(() => {
    const item = propertyReq.data?.items.find((i) => i.item_id === itemId)
      ?? monthReq.data?.items?.find((i) => i.item_id === itemId)
      ?? monthReq.data?.overdue_items?.find((i) => i.item_id === itemId)
    return item ? { overdue: item.overdue, isNew: item.new, verificationBasis: item.verification?.basis ?? null } : undefined
  }, [propertyReq.data, monthReq.data, itemId])

  const detailOpen = !!propertyId

  const panel = detailOpen ? (
    <PropertyUpdatesPanel
      month={month}
      data={propertyReq.data}
      isLoading={propertyReq.isLoading || (!!propertyId && !month)}
      error={propertyReq.error}
      onRetry={() => { propertyReq.retry(); refreshMonth() }}
      onClose={closeProperty}
      onOpenItem={openItem}
      activeItemId={itemId}
      fallback={fallback}
    />
  ) : null

  return (
    <div className="h-full flex flex-col bg-[#F8F9FB] dark:bg-[#0f0f0f]">
      <div className="px-5 pt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" aria-label="Queue view">
          <button type="button" aria-pressed={view === "timeline"} onClick={() => setView("timeline")} className="rounded-lg border px-3 py-2 text-sm font-semibold border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-200 aria-pressed:border-orange-300 aria-pressed:bg-orange-50 aria-pressed:text-orange-800 dark:aria-pressed:border-orange-400/50 dark:aria-pressed:bg-orange-500/15 dark:aria-pressed:text-orange-200">By date</button>
          <button type="button" aria-pressed={view === "properties"} onClick={() => setView("properties")} className="rounded-lg border px-3 py-2 text-sm font-semibold border-gray-200 dark:border-white/15 text-gray-700 dark:text-gray-200 aria-pressed:border-orange-300 aria-pressed:bg-orange-50 aria-pressed:text-orange-800 dark:aria-pressed:border-orange-400/50 dark:aria-pressed:bg-orange-500/15 dark:aria-pressed:text-orange-200">By property</button>
        </div>
        <Link className="text-sm font-semibold text-orange-600 underline" href="/messages/celebrations">Reconnection opportunities</Link></div>
      <div className="flex flex-1 overflow-hidden gap-4 p-4">
        {/* Left: property list */}
        <div
          className={`flex flex-col w-full bg-white dark:bg-[#1a1a1a] border border-gray-100 dark:border-white/10 rounded-2xl overflow-hidden h-full transition-all duration-300 ${
            detailOpen ? "lg:w-125 lg:flex-shrink-0" : ""
          }`}
        >
          {view === "timeline" && (monthReq.isLoading || monthReq.error || monthReq.data?.items !== undefined) ? (
            <MonthlyTimeline month={month} data={monthReq.data} isLoading={monthReq.isLoading}
              error={monthReq.error} onRetry={monthReq.retry} onOpenItem={openItem} />
          ) : <PropertyQueueList
            month={month}
            data={monthReq.data}
            isLoading={monthReq.isLoading}
            error={monthReq.error}
            onRetry={monthReq.retry}
            selectedPropertyId={propertyId}
            onSelect={openProperty}
            onCloseDetails={closeProperty}
            expanded={!detailOpen}
          />}
        </div>

        {/* Right: the property's updates */}
        {panel && (
          <>
            <div className="fixed inset-0 z-50 lg:relative lg:inset-auto lg:z-auto flex flex-col flex-1 min-w-0 bg-white dark:bg-[#1a1a1a] border border-gray-100 dark:border-white/10 lg:rounded-2xl overflow-hidden">
              {panel}
            </div>

          </>
        )}
      </div>

      <MessageCard itemId={itemId} flags={openFlags} onClose={closeItem} onChanged={handleChanged} />
    </div>
  )
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="h-full bg-[#F8F9FB] dark:bg-[#0f0f0f]" />}>
      <MessagesQueue />
    </Suspense>
  )
}
