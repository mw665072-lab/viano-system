"use client"

import Link from "next/link"
import { useEffect, useMemo, useRef } from "react"
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react"
import { Skeleton } from "@/components/dashboard/home/ui"
import { formatMonth, isValidMonth, shiftMonth } from "@/lib/outreach-dates"
import { stepSelection } from "@/lib/messages-view"
import { MessagePanel, StackedMessage, type PanelActions } from "./message-panel"
import { FOCUS_RING, ToastViewport, ViewTabs } from "./parts"
import { QueueColumn } from "./queue-column"
import { ClientPanel, SentDetail, type ClientInfo } from "./side-panels"
import type { MessagesPageState } from "./use-messages"

const ARROW = `flex h-10 w-10 flex-none items-center justify-center rounded-[12px] border border-control-border bg-control text-ink hover:bg-control-hover ${FOCUS_RING}`

function MonthNav({ m }: { m: MessagesPageState }) {
  if (!isValidMonth(m.month)) {
    return (
      <div className="flex items-center gap-2" aria-hidden="true">
        <Skeleton className="h-10 w-10 rounded-[12px]" />
        <Skeleton className="h-5 w-32 rounded" />
        <Skeleton className="h-10 w-10 rounded-[12px]" />
      </div>
    )
  }
  return (
    <nav aria-label="Month" className="flex items-center gap-2">
      <Link href={m.monthHref(shiftMonth(m.month, -1))} replace scroll={false} aria-label="Previous month" className={ARROW}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </Link>
      <span aria-live="polite" className="min-w-[9.5rem] text-center text-base font-extrabold text-ink">
        {formatMonth(m.month)}
      </span>
      <Link href={m.monthHref(shiftMonth(m.month, 1))} replace scroll={false} aria-label="Next month" className={ARROW}>
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </Link>
    </nav>
  )
}

function TypeFilter({ m }: { m: MessagesPageState }) {
  return (
    <div className="relative">
      <select
        aria-label="Filter by type"
        value={m.kind ?? ""}
        onChange={(e) => m.setKind(e.target.value || null)}
        className={`h-10 appearance-none rounded-[12px] border border-control-border bg-control pl-3 pr-9 text-sm font-semibold text-ink ${FOCUS_RING}`}
      >
        <option value="">All types</option>
        {m.types.map((type) => (
          <option key={type.value} value={type.value}>
            {type.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
    </div>
  )
}

/** Desktop Messages (768px and up): toolbar, then queue · selected message · client, each scrolling on its own. */
export function DesktopMessages({ m }: { m: MessagesPageState }) {
  const copyRef = useRef<(() => void) | null>(null)

  // J/K move through the current view; C copies the selected message. Not while typing.
  const selectRef = useRef({ order: m.viewOrder, selected: m.selectedId, select: m.select })
  useEffect(() => {
    selectRef.current = { order: m.viewOrder, selected: m.selectedId, select: m.select }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return
      const key = e.key.toLowerCase()
      const { order, selected, select } = selectRef.current
      if (key === "j" || key === "k") {
        const next = stepSelection(order, selected, key === "j" ? 1 : -1)
        if (next && next !== selected) {
          e.preventDefault()
          select(next)
        }
      } else if (key === "c" && copyRef.current) {
        e.preventDefault()
        copyRef.current()
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  const { show } = m.toasts
  const actions: PanelActions = {
    today: m.today,
    toast: (text) => show({ text }, 3000),
    markSent: (meta, copied) => {
      const wasSelected = m.selectedId === meta.item_id
      const next = m.markSent(meta, { copied, onUndo: () => m.select(meta.item_id) })
      if (wasSelected) m.select(next)
    },
    onChanged: m.refreshLists,
  }

  const selectedPending = useMemo(() => m.pending.find((item) => item.item_id === m.selectedId) ?? null, [m.pending, m.selectedId])
  const selectedSent = useMemo(() => m.sent.find((item) => item.item_id === m.selectedId) ?? null, [m.sent, m.selectedId])
  const client: ClientInfo | null = selectedPending
    ? { propertyId: selectedPending.property_id, homeowner: selectedPending.homeowner, address: selectedPending.address }
    : selectedSent
      ? { propertyId: selectedSent.property_id, homeowner: selectedSent.homeowner, address: selectedSent.address }
      : null
  const index = m.selectedId ? m.viewOrder.indexOf(m.selectedId) : -1
  const nextId = index >= 0 ? m.viewOrder[index + 1] ?? null : null
  const nextItem = nextId ? m.pending.find((item) => item.item_id === nextId) ?? null : null
  const clientGroup = m.view === "client" ? m.clients.find((group) => group.items.some((item) => item.item_id === m.selectedId)) ?? null : null
  const inlineClient = client ? <div className="xl:hidden"><ClientPanel m={m} client={client} inline /></div> : null

  let middle: React.ReactNode
  if (m.view === "sent") {
    middle =
      selectedSent && selectedSent.item_id ? (
        <div className="relative h-full overflow-y-auto p-6">
          <SentDetail key={selectedSent.item_id} item={{ ...selectedSent, item_id: selectedSent.item_id }} toast={actions.toast} />
          {inlineClient}
        </div>
      ) : (
        <EmptyMiddle loading={m.contactedReq.isLoading} text="Select a sent message to see it." />
      )
  } else if (clientGroup) {
    middle = (
      <div className="relative h-full overflow-y-auto p-6">
        <h2 className="mb-4 text-[22px] font-extrabold text-ink">
          {clientGroup.name}
          <span className="ml-2 text-sm font-semibold text-ink-muted">{clientGroup.items.length} scheduled</span>
        </h2>
        <div className="space-y-4">
          {clientGroup.items.map((item) => (
            <StackedMessage key={item.item_id} itemId={item.item_id} item={item} actions={actions} />
          ))}
        </div>
        {inlineClient}
      </div>
    )
  } else if (m.selectedId) {
    middle = (
      <MessagePanel
        key={m.selectedId}
        itemId={m.selectedId}
        item={selectedPending}
        actions={actions}
        next={nextItem ? { name: nextItem.homeowner || "Homeowner", date: nextItem.outreach_on } : null}
        onNext={() => nextId && m.select(nextId)}
        copyRef={copyRef}
        footer={inlineClient}
      />
    )
  } else {
    middle = <EmptyMiddle loading={m.monthReq.isLoading} text={m.monthReq.error ? "Messages couldn't be loaded." : "Nothing to send right now."} />
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-5 overflow-hidden px-6 pb-6 pt-6 lg:px-8">
      <div className="flex flex-none flex-wrap items-center gap-3">
        <ViewTabs view={m.view} hrefFor={m.viewHref} dueCount={m.monthReq.data ? m.dueCount : null} panelId="messages-queue" />
        {m.view !== "sent" && <MonthNav m={m} />}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {m.view !== "sent" && m.types.length > 0 && <TypeFilter m={m} />}
          <Link href="/messages/celebrations" className={`inline-flex min-h-10 items-center rounded-md text-sm font-bold text-primary-strong hover:underline underline-offset-2 ${FOCUS_RING}`}>
            Reconnection opportunities
          </Link>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-5">
        <QueueColumn m={m} panelId="messages-queue" />
        <section aria-label={m.view === "sent" ? "Sent message" : "Selected message"} className="relative min-h-0 min-w-0 flex-[3_1_440px] overflow-hidden rounded-[24px] border border-surface-border bg-surface">
          {middle}
        </section>
        {client && (
          <aside aria-label="Client" className="relative hidden min-h-0 min-w-0 flex-[1_1_240px] overflow-y-auto rounded-[24px] border border-surface-border bg-surface p-6 xl:block xl:max-w-[280px]">
            <ClientPanel m={m} client={client} />
          </aside>
        )}
      </div>
      <ToastViewport toasts={m.toasts.toasts} dismiss={m.toasts.dismiss} bottomClass="bottom-6" />
    </div>
  )
}

function EmptyMiddle({ loading, text }: { loading: boolean; text: string }) {
  if (loading) {
    return (
      <div className="space-y-4 p-6" aria-busy="true">
        <Skeleton className="h-6 w-48 rounded-full" />
        <Skeleton className="h-7 w-3/4 rounded" />
        <Skeleton className="h-40 w-full rounded-[14px]" />
      </div>
    )
  }
  return <p className="flex h-full items-center justify-center p-6 text-sm text-ink-muted">{text}</p>
}
