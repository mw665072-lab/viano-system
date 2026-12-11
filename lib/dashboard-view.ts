import type {
    FlaggedSystem,
    OutreachContactedItem,
    OutreachMonthItem,
    PropertyOpportunityItem,
    RequiringActionProperty,
    ScheduledAlert,
} from "./api"

/**
 * What the dashboard shows, worked out from the API answers. Plain functions with type-only
 * imports, so the unit tests load this file on its own. Dates are the API's "YYYY-MM-DD" strings,
 * compared as strings and counted in whole calendar days (never through `new Date("YYYY-MM-DD")`,
 * which is UTC midnight and lands on the previous day in US timezones).
 */

/** Today plus the next six days: "this week". */
export const WEEK_DAYS = 7

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

function dayIndex(day: string): number {
    const [y, m, d] = day.split("-").map(Number)
    return Math.round(Date.UTC(y, m - 1, d) / 86_400_000)
}

function dayFromIndex(index: number): string {
    const date = new Date(index * 86_400_000)
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`
}

export function isDay(value: unknown): value is string {
    return typeof value === "string" && DAY_RE.test(value)
}

/** `day` moved by `days` calendar days. */
export function addDays(day: string, days: number): string {
    return dayFromIndex(dayIndex(day) + days)
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
    return dayIndex(to) - dayIndex(from)
}

/** The months ("YYYY-MM") this week touches: one, or two when it runs into next month. */
export function monthsForWeek(today: string): string[] {
    const first = today.slice(0, 7)
    const last = addDays(today, WEEK_DAYS - 1).slice(0, 7)
    return first === last ? [first] : [first, last]
}

export type Tone = "red" | "amber" | "green" | "gray" | "blue"

export interface Chip {
    tone: Tone
    label: string
}

export interface WeekMessage {
    id: string
    /** The Messages month that lists it: open it with /messages?month=…&item=…. */
    month: string
    propertyId: string
    client: string
    address: string
    date: string
    overdue: boolean
    /** Days late (overdue) or days to go (upcoming). */
    days: number
    due: Chip
    type: Chip
    /** Title and reason on one line. */
    reason: string
    /** Month and day for the date block, plus its spoken label. */
    monthShort: string
    dayOfMonth: number
    dateLabel: string
}

const KIND_LABELS: Record<string, string> = {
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

const KIND_TONES: Record<string, Tone> = {
    check_in: "blue",
    intro: "blue",
    celebration: "green",
    anniversary: "green",
    home_value: "green",
    negotiated_win: "green",
}

/** Priority 1 is the highest the backend sends (the same scale as alert priorities: 1 High, 2 Medium, 3 Low). */
const CRITICAL_PRIORITY = 1

/** The touchpoint's type chip: kind label, red with "· Critical" at the top priority. */
export function typeChip(kind: string, priority: number | null | undefined): Chip {
    const label = KIND_LABELS[kind] ?? KIND_LABELS.other
    if (priority === CRITICAL_PRIORITY) return { tone: "red", label: `${label} · Critical` }
    return { tone: KIND_TONES[kind] ?? "gray", label }
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

/** "Overdue · 3 days" (red), "Today" (amber), "In 4 days" (amber). The text always says the state. */
export function dueChip(date: string, today: string, overdue: boolean): Chip {
    const days = daysBetween(today, date)
    if (overdue || days < 0) {
        const late = Math.max(0, -days)
        return { tone: "red", label: late > 0 ? `Overdue · ${plural(late, "day")}` : "Overdue" }
    }
    if (days === 0) return { tone: "amber", label: "Today" }
    return { tone: "amber", label: `In ${plural(days, "day")}` }
}

/** Short due chip for the phone rows: "Overdue", "Today", "In 3 days". */
export function shortDueLabel(message: Pick<WeekMessage, "overdue" | "due">): string {
    return message.overdue ? "Overdue" : message.due.label
}

/**
 * This week's messages: everything overdue plus everything due from today through the next six
 * days, oldest first. `sources` are the months' lists (`items` and `overdue_items`) with the month
 * each came from; an item listed twice is shown once.
 */
export function buildWeek(sources: { month: string; items: OutreachMonthItem[] | undefined }[], today: string): WeekMessage[] {
    const lastDay = addDays(today, WEEK_DAYS - 1)
    const seen = new Set<string>()
    const week: (WeekMessage & { priority: number })[] = []
    for (const { month, items } of sources) {
        for (const item of items ?? []) {
            if (seen.has(item.item_id) || !isDay(item.outreach_on)) continue
            const overdue = item.overdue || item.outreach_on < today
            if (!overdue && item.outreach_on > lastDay) continue
            seen.add(item.item_id)
            const [, m, d] = item.outreach_on.split("-").map(Number)
            const days = daysBetween(today, item.outreach_on)
            const due = dueChip(item.outreach_on, today, overdue)
            week.push({
                id: item.item_id,
                month,
                propertyId: item.property_id,
                client: item.homeowner,
                address: item.address,
                date: item.outreach_on,
                overdue,
                days: Math.abs(days),
                due,
                type: typeChip(item.kind, item.priority),
                reason: [item.title, item.reason].filter(Boolean).join(" · "),
                monthShort: MONTHS_SHORT[m - 1],
                dayOfMonth: d,
                dateLabel: `${MONTHS_LONG[m - 1]} ${d}, ${overdue ? "overdue" : due.label.toLowerCase()}`,
                priority: item.priority ?? 99,
            })
        }
    }
    week.sort((a, b) => a.date.localeCompare(b.date) || a.priority - b.priority || a.id.localeCompare(b.id))
    for (const message of week) delete (message as Partial<typeof message>).priority
    return week
}

/**
 * Sent this week: updates marked contacted in the last seven days (today included). Marking an
 * update contacted is how the app records that the agent sent it; it then leaves the pending list.
 */
export function sentThisWeek(contacted: OutreachContactedItem[] | undefined, today: string): number {
    const first = addDays(today, -(WEEK_DAYS - 1))
    return (contacted ?? []).filter(item => isDay(item.contacted_on) && item.contacted_on >= first && item.contacted_on <= today).length
}

/** The first word of a name ("Jane" from "Jane & Tom Doe"), for "Start with Jane". */
export function firstName(name: string | null | undefined): string {
    return (name ?? "").trim().split(/\s+/)[0] ?? ""
}

// ---- Needs attention ----

const SYSTEM_LABELS: Record<string, string> = {
    roof_shingle: "Roof",
    roof_tile: "Roof",
    roof_metal: "Roof",
    roof_flat: "Roof",
    water_heater: "Water heater",
    hvac: "HVAC",
    ac: "A/C",
    electrical: "Electrical",
    plumbing: "Plumbing",
}

export function systemLabel(systemType: string): string {
    return SYSTEM_LABELS[systemType] ?? systemType.replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase())
}

export interface AttentionItem {
    property: RequiringActionProperty
    system: FlaggedSystem
    /** "HVAC Unit 2 · Replace soon": the system's name (or type) and the action. */
    issue: string
    /** Tier 2 is the critical tier: shown in red. */
    critical: boolean
}

/** Every flagged system, critical (Tier 2) first, then the most worn. */
export function attentionItems(properties: RequiringActionProperty[] | undefined): AttentionItem[] {
    const items: AttentionItem[] = []
    for (const property of properties ?? []) {
        for (const system of property.flagged_systems) {
            const name = system.name?.trim() || systemLabel(system.system_type)
            items.push({
                property,
                system,
                issue: [name, system.action_label].filter(Boolean).join(" · "),
                critical: system.alert_tier === "Tier 2",
            })
        }
    }
    return items.sort((a, b) => Number(b.critical) - Number(a.critical) || b.system.percentage_used - a.system.percentage_used)
}

export interface AttentionProperty {
    property: RequiringActionProperty
    systemCount: number
    critical: boolean
}

/** Flagged properties, the ones with critical or more systems first. */
export function attentionProperties(properties: RequiringActionProperty[] | undefined): AttentionProperty[] {
    return (properties ?? [])
        .filter(property => property.flagged_systems.length > 0)
        .map(property => ({
            property,
            systemCount: property.flagged_systems.length,
            critical: property.flagged_systems.some(system => system.alert_tier === "Tier 2"),
        }))
        .sort((a, b) => Number(b.critical) - Number(a.critical) || b.systemCount - a.systemCount)
}

export function flaggedSystemCount(properties: RequiringActionProperty[] | undefined): number {
    return (properties ?? []).reduce((total, property) => total + property.flagged_systems.length, 0)
}

export function systemsOverdueLabel(count: number): string {
    return `${plural(count, "system")} overdue`
}

// ---- Money ----

/** "+$78.2K", "+$1.3M", "+$950": a compact dollar gain. */
export function formatGain(amount: number): string {
    const sign = amount < 0 ? "−" : "+"
    const value = Math.abs(amount)
    const compact = (n: number, suffix: string) => `${(Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "")}${suffix}`
    const text = value >= 999_950 ? compact(value / 1_000_000, "M") : value >= 1000 ? compact(value / 1000, "K") : String(Math.round(value))
    return `${sign}$${text}`
}

export function totalGain(properties: PropertyOpportunityItem[] | undefined): number {
    return (properties ?? []).reduce((total, property) => total + (Number.isFinite(property.appreciation_amount) ? property.appreciation_amount : 0), 0)
}

/**
 * "Bought Mar 2019" from an ISO date ("2019-03-14" or a timestamp). Any other non-empty text is
 * shown as the server sent it; null when there is no date.
 */
export function boughtLabel(lastSaleDate: string | null | undefined): string | null {
    const raw = (lastSaleDate ?? "").trim()
    if (!raw) return null
    const match = /^(\d{4})-(\d{2})/.exec(raw)
    const month = match ? Number(match[2]) : 0
    if (!match || month < 1 || month > 12) return `Bought ${raw}`
    return `Bought ${MONTHS_SHORT[month - 1]} ${match[1]}`
}

// ---- Alerts ----

const PRIORITY_CHIPS: Record<number, Chip> = {
    1: { tone: "red", label: "High" },
    2: { tone: "amber", label: "Medium" },
    3: { tone: "gray", label: "Low" },
}

export function priorityChip(priority: number): Chip {
    return PRIORITY_CHIPS[priority] ?? PRIORITY_CHIPS[1]
}

/** The most recent alerts first. */
export function recentAlerts(alerts: ScheduledAlert[] | undefined, count: number): ScheduledAlert[] {
    return [...(alerts ?? [])].sort((a, b) => (b.scheduled_for ?? "").localeCompare(a.scheduled_for ?? "")).slice(0, count)
}

/** "Mon, December 14" style date line for the phone greeting. */
export function greetingDate(today: Date): string {
    return today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
}
