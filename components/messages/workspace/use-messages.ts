"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { getOutreachErrorCode, outreachAPI, type OutreachContactedItem, type OutreachKind } from "@/lib/api"
import { DASHBOARD_KEYS, useOutreachContacted, useOutreachMonth, useRequiringAction } from "@/lib/dashboard-data"
import { fetchShared } from "@/lib/shared-request"
import { isValidMonth, shiftMonth, todayISO } from "@/lib/outreach-dates"
import {
  clientFirstName,
  clientGroups,
  dueCount,
  groupQueue,
  nextAfterRemoval,
  parseView,
  queueOrder,
  sentList,
  typeOptions,
  type MessagesView,
} from "@/lib/messages-view"
import { useToasts } from "./parts"

/** Undo window for "Mark sent": the contact is recorded when it closes. */
export const UNDO_MS = 5000

/** What Mark sent needs to know about a message (from its card or its list row). */
export interface SentMeta {
  item_id: string
  property_id: string
  address: string
  homeowner: string
  title: string
  kind: OutreachKind
  outreach_on: string | null
  month: string | null
}

interface SessionSent {
  item: OutreachContactedItem
  /** pending: inside the undo window; recorded: the server has it. */
  state: "pending" | "recorded"
}

/**
 * The Messages page's state: the URL (`?month=…&view=upcoming|client|sent&id=…`; the older
 * `item` and `property` parameters still work), the lists, and Mark sent with its undo window.
 */
export function useMessagesPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const monthParam = searchParams.get("month")
  const idParam = searchParams.get("id") ?? searchParams.get("item")
  const propertyParam = searchParams.get("property")
  const clientFilter = searchParams.get("client")
  const view: MessagesView = parseView(searchParams.get("view") ?? (propertyParam && !idParam ? "client" : null))
  const [today] = useState(todayISO)
  const [kind, setKind] = useState<string | null>(null)

  const monthReq = useOutreachMonth(monthParam)
  const contactedReq = useOutreachContacted()
  const systemsReq = useRequiringAction()
  const month = monthReq.data?.month ?? (isValidMonth(monthParam) ? monthParam : null)

  // Marked sent in this session: hidden from the queue at once, listed under Sent at once.
  const [session, setSession] = useState<Record<string, SessionSent>>({})
  const sessionIds = useMemo(() => new Set(Object.keys(session)), [session])

  const scopedMonth = useMemo(() => !clientFilter || !monthReq.data ? monthReq.data : {
    ...monthReq.data,
    items: monthReq.data.items?.filter(item => item.property_id === clientFilter),
    overdue_items: monthReq.data.overdue_items?.filter(item => item.property_id === clientFilter),
  }, [monthReq.data, clientFilter])
  const allGroups = useMemo(() => groupQueue(scopedMonth, today, { exclude: sessionIds }), [scopedMonth, today, sessionIds])
  const groups = useMemo(() => groupQueue(scopedMonth, today, { exclude: sessionIds, kind }), [scopedMonth, today, sessionIds, kind])
  const order = useMemo(() => queueOrder(groups), [groups])
  const pending = useMemo(() => queueOrder(allGroups), [allGroups])
  const clients = useMemo(() => clientGroups(order, today), [order, today])
  const types = useMemo(() => typeOptions(pending), [pending])
  const sessionItems = useMemo(() => Object.values(session).map((entry) => entry.item), [session])
  const sent = useMemo(() => sentList(contactedReq.data?.items ?? [], sessionItems).filter(item => !clientFilter || item.property_id === clientFilter), [contactedReq.data, sessionItems, clientFilter])

  // The selection. Without an id: the property's first message (older links), else the view's first.
  const fromProperty = propertyParam && !idParam ? pending.find((item) => item.property_id === propertyParam)?.item_id ?? null : null
  const requestedId = idParam ?? fromProperty
  const viewOrder = useMemo(
    () =>
      view === "sent"
        ? sent.flatMap((item) => (item.item_id ? [item.item_id] : []))
        : view === "client"
          ? clients.flatMap((group) => group.items.map((item) => item.item_id))
          : order.map((item) => item.item_id),
    [view, sent, clients, order],
  )
  const selectedId = requestedId ?? viewOrder[0] ?? null

  // ---- URLs ----

  const hrefWith = useCallback(
    (patch: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString())
      params.delete("item")
      params.delete("property")
      for (const [key, value] of Object.entries(patch)) {
        if (value == null) params.delete(key)
        else params.set(key, value)
      }
      if (params.get("view") === "upcoming") params.delete("view")
      const qs = params.toString()
      return qs ? `/messages?${qs}` : "/messages"
    },
    [searchParams],
  )
  const viewHref = useCallback((next: MessagesView) => hrefWith({ view: next, id: null }), [hrefWith])
  const itemHref = useCallback((id: string | null, inView: MessagesView = view) => hrefWith({ view: inView, id }), [hrefWith, view])
  const monthHref = useCallback((next: string) => hrefWith({ month: next, id: null }), [hrefWith])
  const select = useCallback(
    (id: string | null, mode: "push" | "replace" = "replace") => {
      const href = itemHref(id)
      if (mode === "push") router.push(href, { scroll: false })
      else router.replace(href, { scroll: false })
    },
    [itemHref, router],
  )

  // ---- Refreshing ----

  const { refresh: refreshMonth } = monthReq
  const { refresh: refreshContacted } = contactedReq
  const refreshLists = useCallback(() => {
    void refreshMonth().catch(() => {})
    void refreshContacted().catch(() => {})
    // The tab bar's unsent badge reads the current month.
    if (monthParam) void fetchShared(DASHBOARD_KEYS.outreachMonth("current"), () => outreachAPI.getMonth(), 0).catch(() => {})
  }, [refreshMonth, refreshContacted, monthParam])

  // ---- Mark sent, with Undo ----

  const toasts = useToasts()
  const { show } = toasts
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const forget = (id: string) =>
    setSession((current) => {
      if (!current[id]) return current
      const next = { ...current }
      delete next[id]
      return next
    })

  const commit = useCallback(
    (meta: SentMeta) => {
      const id = meta.item_id
      timers.current.delete(id)
      outreachAPI
        .complete(id, todayISO())
        .then((res) => {
          setSession((current) =>
            current[id] ? { ...current, [id]: { item: { ...current[id].item, contacted_on: res.contacted_on, recorded_at: res.recorded_at }, state: "recorded" } } : current,
          )
          refreshLists()
        })
        .catch((err: unknown) => {
          const code = getOutreachErrorCode(err)
          if (code === "already_contacted") {
            setSession((current) => (current[id] ? { ...current, [id]: { ...current[id], state: "recorded" } } : current))
          } else {
            forget(id)
            show(
              code === "withdrawn"
                ? { text: "That message was withdrawn, so it wasn't marked sent.", tone: "error" }
                : { text: `Couldn't mark ${clientFirstName(meta.homeowner)} as sent. Try again.`, tone: "error" },
              7000,
            )
          }
          refreshLists()
        })
    },
    [refreshLists, show],
  )

  /**
   * Moves the message to Sent now and records the contact when the 5-second Undo closes. Returns
   * the message to select next (in the current view's order), for the caller to show.
   */
  const markSent = useCallback(
    (meta: SentMeta, { copied = false, onUndo }: { copied?: boolean; onUndo?: () => void } = {}) => {
      const id = meta.item_id
      if (timers.current.has(id) || session[id]) return null
      const nextId = nextAfterRemoval(viewOrder, id)
      const now = new Date().toISOString()
      setSession((current) => ({
        ...current,
        [id]: {
          state: "pending",
          item: { ...meta, outreach_on: meta.outreach_on, month: meta.month, contacted_on: todayISO(), recorded_at: now },
        },
      }))
      timers.current.set(id, setTimeout(() => commit(meta), UNDO_MS))
      const name = clientFirstName(meta.homeowner)
      show(
        {
          text: copied ? `Message copied · ${name} marked sent` : `${name} marked sent`,
          action: {
            label: "Undo",
            run: () => {
              const timer = timers.current.get(id)
              if (!timer) return
              clearTimeout(timer)
              timers.current.delete(id)
              forget(id)
              onUndo?.()
            },
          },
        },
        UNDO_MS,
      )
      return nextId
    },
    [commit, session, show, viewOrder],
  )

  // Leaving the page (or closing the tab) inside an undo window records the contact right away.
  useEffect(() => {
    const map = timers.current
    const flush = () => {
      map.forEach((timer, id) => {
        clearTimeout(timer)
        void outreachAPI.complete(id, todayISO()).catch(() => {})
      })
      map.clear()
    }
    window.addEventListener("pagehide", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      flush()
    }
  }, [])

  return {
    clientFilter,
    clearClientHref: hrefWith({ client: null, property: null, id: null }),
    today,
    month,
    monthParam,
    view,
    kind,
    setKind,
    monthReq,
    contactedReq,
    systemsReq,
    groups,
    order,
    pending,
    dueCount: dueCount(allGroups),
    clients,
    types,
    sent,
    viewOrder,
    requestedId,
    selectedId,
    viewHref,
    itemHref,
    monthHref,
    select,
    refreshLists,
    markSent,
    toasts,
  }
}

export type MessagesPageState = ReturnType<typeof useMessagesPage>

/** The next month after `month` (up to a year ahead) that has scheduled messages; null if none. */
export function useNextMonthWithMessages(month: string | null, enabled: boolean): string | null | undefined {
  const [found, setFound] = useState<{ from: string; month: string | null } | null>(null)
  useEffect(() => {
    if (!enabled || !month) return
    let live = true
    void (async () => {
      for (let step = 1; step <= 12; step++) {
        const next = shiftMonth(month, step)
        try {
          const data = await fetchShared(DASHBOARD_KEYS.outreachMonth(next), () => outreachAPI.getMonth(next), 60_000)
          if ((data.items?.length ?? 0) > 0) {
            if (live) setFound({ from: month, month: next })
            return
          }
        } catch {
          break
        }
        if (!live) return
      }
      if (live) setFound({ from: month, month: null })
    })()
    return () => {
      live = false
    }
  }, [month, enabled])
  return found && found.from === month ? found.month : undefined
}
