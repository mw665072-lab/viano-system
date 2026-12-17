// lib/messages-view.ts - Pure helpers for the Messages page (queue groups, due chips, clients,
// calendar links). Type-only imports, so the unit tests can load this file on its own.

import type { OutreachContactedItem, OutreachKind, OutreachMonthItem, OutreachMonthResponse } from "./api"
import type { Tone } from "./dashboard-view"

export type MessagesView = "upcoming" | "client" | "sent"

export const MESSAGE_VIEWS: { id: MessagesView; label: string }[] = [
    { id: "upcoming", label: "Upcoming" },
    { id: "client", label: "By client" },
    { id: "sent", label: "Sent" },
]

export function parseView(value: string | null | undefined): MessagesView {
    return value === "client" || value === "sent" ? value : "upcoming"
}

// ---- Dates ("YYYY-MM-DD", read in local time) ----

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDay(day: string): Date {
    const [y, m, d] = day.split("-").map(Number)
    return new Date(y, m - 1, d)
}

function isoOf(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function addDays(day: string, days: number): string {
    const date = parseDay(day)
    date.setDate(date.getDate() + days)
    return isoOf(date)
}

/** "Thu, Dec 10" (or another format). Anything that isn't a date comes back unchanged. */
export function dayLabel(day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
    return DAY_RE.test(day) ? parseDay(day).toLocaleDateString("en-US", opts) : day
}

/** "Dec 10". */
export function shortDay(day: string): string {
    return dayLabel(day, { month: "short", day: "numeric" })
}

// ---- The queue ----

type QueueItem = Pick<OutreachMonthItem, "item_id" | "outreach_on" | "priority" | "overdue">

/** Pending from an earlier month, or dated before today and still pending. */
export function isOverdue(item: Pick<QueueItem, "outreach_on" | "overdue">, today: string): boolean {
    return item.overdue || item.outreach_on < today
}

export interface QueueGroups<T extends QueueItem = OutreachMonthItem> {
    overdue: T[]
    thisWeek: T[]
    later: T[]
}

export function compareQueue(a: QueueItem, b: QueueItem): number {
    return a.outreach_on.localeCompare(b.outreach_on) || (a.priority ?? 99) - (b.priority ?? 99) || a.item_id.localeCompare(b.item_id)
}

/**
 * The month's pending messages plus the overdue carry-over, without duplicates, oldest first:
 * overdue, then today through the next six days, then the rest of the month.
 */
export function groupQueue(
    month: Pick<OutreachMonthResponse, "items" | "overdue_items"> | undefined | null,
    today: string,
    { exclude, kind }: { exclude?: ReadonlySet<string>; kind?: string | null } = {},
): QueueGroups {
    const seen = new Set<string>()
    const all: OutreachMonthItem[] = []
    for (const item of [...(month?.overdue_items ?? []), ...(month?.items ?? [])]) {
        if (seen.has(item.item_id) || exclude?.has(item.item_id)) continue
        if (kind && item.kind !== kind) continue
        seen.add(item.item_id)
        all.push(item)
    }
    all.sort(compareQueue)
    const weekEnd = addDays(today, 6)
    const groups: QueueGroups = { overdue: [], thisWeek: [], later: [] }
    for (const item of all) {
        if (isOverdue(item, today)) groups.overdue.push(item)
        else if (item.outreach_on <= weekEnd) groups.thisWeek.push(item)
        else groups.later.push(item)
    }
    return groups
}

export function queueOrder<T extends QueueItem>(groups: QueueGroups<T>): T[] {
    return [...groups.overdue, ...groups.thisWeek, ...groups.later]
}

/** The messages that count as due now: overdue and this week. */
export function dueCount(groups: QueueGroups<QueueItem>): number {
    return groups.overdue.length + groups.thisWeek.length
}

/** Overdue (red), due today (amber) or due later (gray). The words say which. */
export function dueChip(item: Pick<QueueItem, "outreach_on" | "overdue">, today: string): { tone: Tone; label: string } {
    if (isOverdue(item, today)) return { tone: "red", label: `Overdue · due ${dayLabel(item.outreach_on)}` }
    if (item.outreach_on === today) return { tone: "amber", label: "Due today" }
    return { tone: "gray", label: `Due ${dayLabel(item.outreach_on)}` }
}

/** The date at the right of a queue row: "Today", or "Dec 10". */
export function queueDate(item: Pick<QueueItem, "outreach_on">, today: string): string {
    return item.outreach_on === today ? "Today" : shortDay(item.outreach_on)
}

/** The id to select after `id` leaves the list: the next one, else the one before, else none. */
export function nextAfterRemoval(order: readonly string[], id: string): string | null {
    const index = order.indexOf(id)
    if (index < 0) return order[0] ?? null
    return order[index + 1] ?? order[index - 1] ?? null
}

/** J/K: the id `step` places from `id` (clamped), or the first when nothing is selected. */
export function stepSelection(order: readonly string[], id: string | null, step: number): string | null {
    if (order.length === 0) return null
    const index = id ? order.indexOf(id) : -1
    if (index < 0) return order[0]
    return order[Math.min(order.length - 1, Math.max(0, index + step))]
}

// ---- Names and kinds ----

/** "Maria Santos" -> "MS"; one word -> its first two letters. */
export function initials(name: string | null | undefined): string {
    const parts = (name ?? "").trim().split(/\s+/).filter(Boolean)
    if (parts.length === 0) return "?"
    const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)
    return letters.toUpperCase()
}

/** The first name, for "Message to Maria"; "the client" when there's no name. */
export function clientFirstName(name: string | null | undefined): string {
    return (name ?? "").trim().split(/\s+/)[0] || "the client"
}

export const KIND_LABELS: Record<OutreachKind, string> = {
    celebration: "Celebration",
    check_in: "Check-in",
    system_alert: "System alert",
    system_update: "System update check",
    anniversary: "Anniversary",
    insurance: "Insurance",
    home_value: "Home value",
    maintenance: "Maintenance",
    negotiated_win: "Negotiated win",
    intro: "Intro",
    other: "Update",
}

export function kindLabel(kind: string): string {
    return KIND_LABELS[kind as OutreachKind] ?? KIND_LABELS.other
}

/** The type filter: the kinds present, by label. */
export function typeOptions(items: readonly Pick<OutreachMonthItem, "kind">[]): { value: string; label: string }[] {
    const kinds = [...new Set(items.map(item => item.kind))]
    return kinds.map(kind => ({ value: kind, label: kindLabel(kind) })).sort((a, b) => a.label.localeCompare(b.label))
}

/**
 * Two-step: ask first, share contractors only if the client says yes. The API has no flag for it,
 * so a system alert that has contractor recommendations is read as two-step; other messages with
 * recommendations offer them as an optional extra.
 */
export function isTwoStep(card: { recommendations_available: boolean; kind: string }): boolean {
    return card.recommendations_available && card.kind === "system_alert"
}

/** "HVAC contractor" -> "HVAC contractors"; null -> "contractors". */
export function pluralTrade(trade: string | null | undefined): string {
    const t = trade?.trim()
    if (!t) return "contractors"
    return /s$/i.test(t) ? t : `${t}s`
}

// ---- By client ----

export interface ClientGroup<T extends OutreachMonthItem = OutreachMonthItem> {
    key: string
    name: string
    items: T[]
    /** The earliest pending date. */
    next: string
    overdue: number
}

/** The client a message belongs to: the homeowner's name, or the property when there's none. */
export function clientKey(item: Pick<OutreachMonthItem, "homeowner" | "property_id">): string {
    const name = item.homeowner?.trim().toLowerCase()
    return name ? `name:${name}` : `property:${item.property_id}`
}

/** Messages grouped by client: clients with overdue messages first, then by their next date. */
export function clientGroups<T extends OutreachMonthItem>(items: readonly T[], today: string): ClientGroup<T>[] {
    const groups = new Map<string, ClientGroup<T>>()
    for (const item of [...items].sort(compareQueue)) {
        const key = clientKey(item)
        let group = groups.get(key)
        if (!group) {
            group = { key, name: item.homeowner?.trim() || item.address, items: [], next: item.outreach_on, overdue: 0 }
            groups.set(key, group)
        }
        group.items.push(item)
        if (isOverdue(item, today)) group.overdue += 1
    }
    return [...groups.values()].sort((a, b) => (b.overdue > 0 ? 1 : 0) - (a.overdue > 0 ? 1 : 0) || a.next.localeCompare(b.next) || a.name.localeCompare(b.name))
}

// ---- Sent ----

/** Sent messages, newest first: this session's (not yet listed by the server) ahead of the server's. */
export function sentList(server: readonly OutreachContactedItem[], session: readonly OutreachContactedItem[]): OutreachContactedItem[] {
    const seen = new Set<string>()
    const out: OutreachContactedItem[] = []
    for (const item of [...session, ...server]) {
        const key = item.item_id ?? `${item.property_id}|${item.title}|${item.recorded_at}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push(item)
    }
    return out.sort((a, b) => b.contacted_on.localeCompare(a.contacted_on) || b.recorded_at.localeCompare(a.recorded_at))
}

/** "{sent} of {total} sent" for a month: sent this month, out of sent plus still pending. */
export function monthProgress(month: string, pending: number, sent: readonly Pick<OutreachContactedItem, "month">[]): { sent: number; total: number } {
    const done = sent.filter(item => item.month === month).length
    return { sent: done, total: done + pending }
}

/** "Dec 1 – 31, 2026". */
export function monthRange(month: string): string {
    const [y, m] = month.split("-").map(Number)
    if (!y || !m) return month
    const last = new Date(y, m, 0).getDate()
    const name = new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" })
    return `${name} 1 – ${last}, ${y}`
}

// ---- One property this month ----

export interface PropertyMonth {
    scheduled: number
    /** The property's next pending message after the selected one. */
    nextAfter: string | null
    /** The latest contact this month, if any. */
    contactedOn: string | null
}

export function propertyMonth(
    pending: readonly Pick<OutreachMonthItem, "item_id" | "property_id" | "outreach_on" | "priority" | "overdue">[],
    sent: readonly Pick<OutreachContactedItem, "property_id" | "month" | "contacted_on">[],
    propertyId: string,
    selectedId: string | null,
    month: string | null,
): PropertyMonth {
    const mine = pending.filter(item => item.property_id === propertyId).sort(compareQueue)
    const selected = mine.find(item => item.item_id === selectedId)
    const after = selected ? mine.filter(item => item.item_id !== selected.item_id && compareQueue(item, selected) > 0) : mine
    const contacted = sent
        .filter(item => item.property_id === propertyId && (!month || item.month === month))
        .map(item => item.contacted_on)
        .sort()
    return { scheduled: mine.length, nextAfter: after[0]?.outreach_on ?? null, contactedOn: contacted[contacted.length - 1] ?? null }
}

// ---- Systems to watch ----

/** Red when past its typical life, amber when near it. */
export function systemAgeTone(system: { current_age: number; lifespan_min: number }): Tone {
    return system.current_age >= system.lifespan_min ? "red" : "amber"
}

export function yearsLabel(age: number): string {
    return `${(Math.round(age * 10) / 10).toFixed(1)} yrs`
}

// ---- Calendar ----

function compact(day: string): string {
    return day.replace(/-/g, "")
}

function icsEscape(text: string): string {
    return text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1")
}

/** An all-day calendar event as an .ics file. */
export function icsEvent({ uid, title, day, description, now }: { uid: string; title: string; day: string; description?: string; now: Date }): string {
    const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
    return [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Viano//Messages//EN",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        `UID:${uid}@viano.io`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${compact(day)}`,
        `DTEND;VALUE=DATE:${compact(addDays(day, 1))}`,
        `SUMMARY:${icsEscape(title)}`,
        ...(description ? [`DESCRIPTION:${icsEscape(description)}`] : []),
        "END:VEVENT",
        "END:VCALENDAR",
        "",
    ].join("\r\n")
}

/** The same all-day event as a Google Calendar link. */
export function googleCalendarUrl({ title, day, details }: { title: string; day: string; details?: string }): string {
    const params = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${compact(day)}/${compact(addDays(day, 1))}` })
    if (details) params.set("details", details)
    return `https://calendar.google.com/calendar/render?${params.toString()}`
}
