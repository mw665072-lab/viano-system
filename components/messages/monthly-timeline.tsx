"use client"

import Link from "next/link"
import { ApiError, getFriendlyErrorMessage, type OutreachMonthItem, type OutreachMonthResponse } from "@/lib/api"
import { formatDay, formatMonth } from "@/lib/outreach-dates"
import { MonthSwitcher } from "./month-switcher"
import { ErrorBox } from "./list-states"
import { NewBadge, VerificationChip } from "./status-badges"

interface Props {
  month: string | null
  data: OutreachMonthResponse | null
  isLoading: boolean
  error: unknown
  onRetry: () => void
  onOpenItem: (id: string) => void
}

function MessageList({ items, label, onOpenItem }: { items: OutreachMonthItem[]; label: string; onOpenItem: Props["onOpenItem"] }) {
  const sorted = [...items].sort((a, b) => a.outreach_on.localeCompare(b.outreach_on)
    || (a.priority ?? 99) - (b.priority ?? 99) || a.item_id.localeCompare(b.item_id))
  return <ol aria-label={label} className="divide-y divide-gray-100 dark:divide-white/10">
    {sorted.map(item => <li key={item.item_id}>
      <button type="button" onClick={() => onOpenItem(item.item_id)}
        className="w-full flex items-start gap-4 px-5 py-4 text-left hover:bg-orange-50/50 dark:hover:bg-white/5 focus-visible:outline-orange-500">
        <time dateTime={item.outreach_on} className="w-16 shrink-0 rounded-xl bg-gray-50 dark:bg-white/5 p-2 text-center text-sm font-semibold">
          {formatDay(item.outreach_on, { month: "short", day: "numeric" })}
        </time>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold text-gray-900 dark:text-white">{item.title}{item.new && <NewBadge />}</span>
          <span className="mt-1 block text-sm text-gray-600 dark:text-gray-300 break-words">{item.homeowner} · {item.address}</span>
          {item.reason && <span className="mt-1 block text-sm text-gray-500 dark:text-gray-400">{item.reason}</span>}
          <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden"><VerificationChip source={item} /></span>
          <span className="mt-2 inline-block text-sm font-semibold text-orange-600">View message</span>
        </span>
      </button>
    </li>)}
  </ol>
}

export function MonthlyTimeline({ month, data, isLoading, error, onRetry, onOpenItem }: Props) {
  const badMonth = error instanceof ApiError && error.status === 422
  return <>
    <header className="border-b border-gray-100 dark:border-white/10 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Monthly Message Queue</h1>
        <Link href="/messages/contacted" className="text-sm font-semibold text-orange-600">Recently contacted</Link>
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400">Your scheduled messages in date order. One monthly notification brings you here.</p>
      {!badMonth && <MonthSwitcher month={month} />}
    </header>
    <div className="flex-1 min-h-0 overflow-y-auto">
      {isLoading ? <p role="status" className="p-5 text-gray-500">Loading monthly messages…</p>
        : error ? <div className="p-5"><ErrorBox message={badMonth ? "That month isn't valid." : getFriendlyErrorMessage(error, "We couldn't load your messages.")} onRetry={badMonth ? undefined : onRetry}>
          {badMonth && <Link href="/messages" className="underline">Go to this month</Link>}
        </ErrorBox></div>
        : data && <>
          <h2 className="px-5 pt-5 pb-2 text-sm font-semibold">{formatMonth(data.month)} · {data.items?.length ?? 0} scheduled messages</h2>
          {data.items?.length ? <MessageList items={data.items} label="Scheduled this month" onOpenItem={onOpenItem} />
            : <p className="p-5 text-sm text-gray-500">No messages scheduled for this month.</p>}
          {!!data.overdue_items?.length && <section className="border-t border-gray-100 dark:border-white/10">
            <h2 className="px-5 pt-5 pb-2 text-sm font-semibold">Carried over from earlier months</h2>
            <MessageList items={data.overdue_items} label="Carried over messages" onOpenItem={onOpenItem} />
          </section>}
        </>}
    </div>
  </>
}
