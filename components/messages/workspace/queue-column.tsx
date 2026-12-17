"use client"

import Link from "next/link"
import { useState, type ReactNode } from "react"
import { ApiError, type OutreachContactedItem, type OutreachMonthItem } from "@/lib/api"
import { CardError, Skeleton } from "@/components/dashboard/home/ui"
import { formatMonth } from "@/lib/outreach-dates"
import { isOverdue, queueDate, shortDay, type ClientGroup, type QueueGroups } from "@/lib/messages-view"
import { Avatar, FOCUS_RING } from "./parts"
import { useNextMonthWithMessages, type MessagesPageState } from "./use-messages"

const ROW = `flex w-full items-start gap-3 rounded-[14px] border px-3 py-3 text-left transition-colors ${FOCUS_RING}`
const rowState = (selected: boolean) =>
  selected ? "border-selected-border bg-chip-amber" : "border-transparent hover:bg-control-hover"

function GroupLabel({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "red" }) {
  return (
    <h3 className={`px-3 pb-1 pt-4 text-[11px] font-extrabold uppercase tracking-[0.08em] first:pt-1 ${tone === "red" ? "text-danger-ink" : "text-ink-muted"}`}>
      {children}
    </h3>
  )
}

function QueueRow({ item, href, selected, today }: { item: OutreachMonthItem; href: string; selected: boolean; today: string }) {
  const late = isOverdue(item, today)
  return (
    <li>
      <Link href={href} replace scroll={false} aria-current={selected ? "true" : undefined} className={`${ROW} ${rowState(selected)}`}>
        <Avatar name={item.homeowner} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{item.homeowner || "Homeowner"}</span>
            <span className={`flex-none text-[12px] font-bold ${late ? "text-danger-ink" : "text-ink-muted"}`}>
              {late && <span className="sr-only">Overdue, due </span>}
              {queueDate(item, today)}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-ink-body">{item.title}</span>
          <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{item.address}</span>
        </span>
      </Link>
    </li>
  )
}

export function QueueSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-1 p-2" aria-busy="true">
      <span role="status" className="sr-only">Loading messages</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-3 px-3 py-3">
          <Skeleton className="h-10 w-10 flex-none rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/4 rounded" />
            <Skeleton className="h-3 w-full rounded" />
            <Skeleton className="h-3 w-1/2 rounded" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Upcoming: Overdue, This week, and Later this month (collapsed behind "Show n more scheduled"). */
function UpcomingList({ m }: { m: MessagesPageState }) {
  const { groups, today, selectedId } = m
  const laterHasSelection = groups.later.some((item) => item.item_id === selectedId)
  const collapsible = groups.overdue.length + groups.thisWeek.length > 0
  const [showLater, setShowLater] = useState(false)
  const laterOpen = !collapsible || showLater || laterHasSelection
  const total = groups.overdue.length + groups.thisWeek.length + groups.later.length
  const nextMonth = useNextMonthWithMessages(m.month, total === 0 && !m.kind)

  if (total === 0) {
    return (
      <div className="px-3 py-8 text-center">
        <p className="text-sm font-bold text-ink">{m.kind ? "No messages of this type this month." : "Nothing due this month."}</p>
        {!m.kind && nextMonth && (
          <Link href={m.monthHref(nextMonth)} replace scroll={false} className={`mt-2 inline-flex min-h-9 items-center rounded-md text-sm font-bold text-primary-strong hover:underline ${FOCUS_RING}`}>
            Go to {formatMonth(nextMonth)} ›
          </Link>
        )}
      </div>
    )
  }

  const section = (key: keyof QueueGroups, label: string, tone: "muted" | "red" = "muted") => {
    const list = groups[key]
    if (list.length === 0) return null
    return (
      <section key={key} aria-label={`${label}, ${list.length}`}>
        <GroupLabel tone={tone}>
          {label} · {list.length}
        </GroupLabel>
        {(key !== "later" || laterOpen) && (
          <ul className="space-y-1">
            {list.map((item) => (
              <QueueRow key={item.item_id} item={item} href={m.itemHref(item.item_id)} selected={item.item_id === selectedId} today={today} />
            ))}
          </ul>
        )}
        {key === "later" && !laterOpen && (
          <button type="button" onClick={() => setShowLater(true)} className={`mx-3 mt-1 min-h-9 rounded-md text-sm font-bold text-primary-strong hover:underline ${FOCUS_RING}`}>
            Show {list.length} more scheduled
          </button>
        )}
      </section>
    )
  }

  return (
    <>
      {section("overdue", "Overdue", "red")}
      {section("thisWeek", "This week")}
      {section("later", "Later this month")}
    </>
  )
}

function ClientList({ m }: { m: MessagesPageState }) {
  const selectedClient = m.clients.find((group) => group.items.some((item) => item.item_id === m.selectedId))
  if (m.clients.length === 0) return <p className="px-3 py-8 text-center text-sm font-bold text-ink">No scheduled messages this month.</p>
  return (
    <ul className="space-y-1">
      {m.clients.map((group: ClientGroup) => {
        const selected = group === selectedClient
        return (
          <li key={group.key}>
            <Link href={m.itemHref(group.items[0].item_id)} replace scroll={false} aria-current={selected ? "true" : undefined} className={`${ROW} items-center ${rowState(selected)}`}>
              <Avatar name={group.name} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{group.name}</span>
                <span className="mt-0.5 block text-[13px] text-ink-muted">
                  {group.items.length} scheduled · next {shortDay(group.next)}
                  {group.overdue > 0 && <span className="font-bold text-danger-ink"> · {group.overdue} overdue</span>}
                </span>
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

export function SentRow({ item, href, selected }: { item: OutreachContactedItem; href: string | null; selected: boolean }) {
  const body = (
    <>
      <Avatar name={item.homeowner} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-bold text-ink">{item.homeowner || "Homeowner"}</span>
          <span className="flex-none text-[12px] font-bold text-chip-green-ink">Sent {shortDay(item.contacted_on)}</span>
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-ink-body">{item.title}</span>
        <span className="mt-0.5 block truncate text-[12px] text-ink-muted">{item.address}</span>
      </span>
    </>
  )
  return (
    <li>
      {href ? (
        <Link href={href} replace scroll={false} aria-current={selected ? "true" : undefined} className={`${ROW} ${rowState(selected)}`}>
          {body}
        </Link>
      ) : (
        <div className={`${ROW} border-transparent`} title="This update was removed by a later schedule change.">
          {body}
        </div>
      )}
    </li>
  )
}

function SentListView({ m }: { m: MessagesPageState }) {
  if (m.contactedReq.error && !m.contactedReq.data) return <CardError onRetry={() => void m.contactedReq.refresh()} className="m-2" />
  if (m.contactedReq.isLoading && m.sent.length === 0) return <QueueSkeleton />
  if (m.sent.length === 0) return <p className="px-3 py-8 text-center text-sm font-bold text-ink">Nothing sent yet.</p>
  return (
    <ul className="space-y-1">
      {m.sent.map((item, i) => (
        <SentRow key={item.item_id ?? `removed-${i}`} item={item} href={item.item_id ? m.itemHref(item.item_id) : null} selected={item.item_id === m.selectedId} />
      ))}
    </ul>
  )
}

/** The left column: the current view's list. Scrolls on its own. */
export function QueueColumn({ m, panelId }: { m: MessagesPageState; panelId: string }) {
  const badMonth = m.monthReq.error instanceof ApiError && m.monthReq.error.status === 422
  let body: ReactNode
  if (m.view === "sent") body = <SentListView m={m} />
  else if (badMonth) {
    body = (
      <div className="px-3 py-8 text-center text-sm">
        <p className="font-bold text-ink">That month isn&apos;t valid.</p>
        <Link href="/messages" className={`mt-2 inline-flex min-h-9 items-center font-bold text-primary-strong hover:underline ${FOCUS_RING}`}>
          Go to this month
        </Link>
      </div>
    )
  } else if (m.monthReq.error && !m.monthReq.data) body = <CardError onRetry={() => void m.monthReq.refresh()} className="m-2" />
  else if (m.monthReq.isLoading && !m.monthReq.data) body = <QueueSkeleton />
  else body = m.view === "client" ? <ClientList m={m} /> : <UpcomingList m={m} />

  return (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={`messages-tab-${m.view}`}
      className="relative flex min-h-0 min-w-0 flex-[1_1_280px] flex-col overflow-hidden rounded-[24px] border border-surface-border bg-surface md:max-w-[320px]"
    >
      <div className="relative min-h-0 flex-1 overflow-y-auto p-2">{body}</div>
      <p className="flex-none border-t border-surface-border px-5 py-3 text-[12px] text-ink-muted">
        Shortcuts: <kbd className="font-sans font-bold">J</kbd>/<kbd className="font-sans font-bold">K</kbd> next/previous ·{" "}
        <kbd className="font-sans font-bold">C</kbd> copy message
      </p>
    </div>
  )
}
