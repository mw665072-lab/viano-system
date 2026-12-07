/**
 * Dashboard status for a property system.
 *
 * Two independent measurements, never merged:
 * - lifecycle: the effective remaining life. An inspector's dated remaining-life
 *   estimate drives it when one applies (it works without a known age);
 *   otherwise age vs the Viano lifespan. An unknown age with no estimate is
 *   "Age unknown", never "Good".
 * - inspection: the condition the inspection report recorded on its date.
 *
 * Review flags (computed by the API) mark where the two disagree or the
 * inspection recorded a problem, so a favourable lifecycle status can never
 * hide an unsatisfactory inspection.
 */

export interface StatusBadge {
    label: string
    bgColor: string
    textColor: string
    borderColor: string
}

export interface SystemStatusInput {
    age_unknown?: boolean
    percentage_used: number | null
    lifespan_min?: number | null
    lifecycle_status?: string | null
    inspection_condition?: string | null
    inspection_status?: string | null
    age_source?: string | null
    inspection_superseded?: boolean
    review_flags?: ReviewFlag[] | null
    inspector_remaining_life_years?: number | null
    inspector_remaining_life_as_of?: string | null
    inspector_remaining_life_now?: number | null
    lifecycle_remaining_years?: number | null
    inspector_remaining_life_text?: string | null
    inspector_remaining_life_precision?: string | null
    inspector_remaining_life_range?: number[] | null
    inspector_remaining_life_qualitative?: string | null
    remaining_life_verification_status?: string | null
    effective_lifecycle_source?: string | null
    effective_remaining_life_years?: number | null
    estimated_lifecycle_end_date?: string | null
    tier1_date?: string | null
    tier2_date?: string | null
    inspector_estimate_ignored_reason?: string | null
}

export interface ReviewFlag {
    code: string
    severity: 'high' | 'medium' | 'low'
    message: string
}

const NEUTRAL = { bgColor: 'bg-gray-100 dark:bg-white/10', textColor: 'text-gray-600 dark:text-gray-300', borderColor: 'border-gray-200' }
const GREEN = { bgColor: 'bg-[#34C759]/15', textColor: 'text-[#006C1B] dark:text-[#34C759]', borderColor: 'border-transparent' }
const AMBER = { bgColor: 'bg-amber-50 dark:bg-amber-500/15', textColor: 'text-amber-600 dark:text-amber-400', borderColor: 'border-amber-200' }
const ORANGE = { bgColor: 'bg-orange-50 dark:bg-orange-500/15', textColor: 'text-orange-600 dark:text-orange-400', borderColor: 'border-orange-200' }
const RED = { bgColor: 'bg-red-50 dark:bg-red-500/15', textColor: 'text-red-600 dark:text-red-400', borderColor: 'border-red-200' }

/**
 * Lifecycle badge. Thresholds for known ages under the lifespan rule are
 * unchanged (50/75/90%). When the inspector's estimate drives the lifecycle,
 * the badge follows the remaining years and the alert tiers instead
 * (Tier 2 at 0, Tier 1 within 3 years), with or without a known age.
 */
export function getLifecycleBadge(system: SystemStatusInput): StatusBadge {
    if (system.effective_lifecycle_source === 'inspector_estimate' && system.effective_remaining_life_years != null) {
        const left = system.effective_remaining_life_years
        if (system.lifecycle_status === 'critical' || left <= 0) return { label: 'Critical', ...RED }
        if (system.lifecycle_status === 'budgeting' || left <= 3) return { label: 'Warning', ...ORANGE }
        if (left <= 5) return { label: 'Fair', ...AMBER }
        return { label: 'Good', ...GREEN }
    }
    if (system.age_unknown || system.lifecycle_status === 'unknown' || system.lifecycle_status === 'remaining_life_unknown') {
        return { label: 'Age unknown', ...NEUTRAL }
    }
    if (system.lifecycle_status === 'no_lifespan_rule' || (system.lifespan_min != null && system.lifespan_min <= 0)) {
        return { label: 'No lifespan rule', ...NEUTRAL }
    }
    if (system.percentage_used == null) return { label: 'Age unknown', ...NEUTRAL }
    const pct = system.percentage_used
    if (pct < 50) return { label: 'Good', ...GREEN }
    if (pct < 75) return { label: 'Fair', ...AMBER }
    if (pct < 90) return { label: 'Warning', ...ORANGE }
    return { label: 'Critical', ...RED }
}

/** Badge text: percentage-based labels are prefixed so "Fair" is never read as an inspection result. */
export function lifecycleBadgeLabel(badge: StatusBadge): string {
    return ['Good', 'Fair', 'Warning', 'Critical'].includes(badge.label) ? `Lifecycle: ${badge.label}` : badge.label
}

/** Progress-bar colour; no colour (grey) when there is no percentage. */
export function getProgressBarColor(percentageUsed: number | null): string {
    if (percentageUsed == null) return 'bg-gray-300'
    if (percentageUsed < 50) return 'bg-emerald-500'
    if (percentageUsed < 75) return 'bg-amber-400'
    if (percentageUsed < 90) return 'bg-orange-500'
    return 'bg-red-500'
}

/**
 * The report's own condition on the inspection date.
 *
 * Null for systems added by a person (no report describes them) and for
 * systems replaced or reset after the inspection (the report no longer
 * describes them). A report-sourced system with no recorded condition shows
 * "Inspection unknown" rather than nothing, so it is never read as inspected.
 */
export function getInspectionBadge(system: SystemStatusInput): StatusBadge | null {
    if (system.inspection_superseded) return null
    if (system.inspection_status === 'not_inspected' || system.inspection_condition === 'not_assessed') {
        return { label: 'Not assessed at inspection', ...NEUTRAL }
    }
    switch (system.inspection_condition) {
        case 'unsatisfactory': return { label: 'Inspection: Unsatisfactory', ...RED }
        case 'deficient': return { label: 'Inspection: Deficiency noted', ...RED }
        case 'marginal': return { label: 'Inspection: Marginal', ...AMBER }
        case 'satisfactory': return { label: 'Inspection: Satisfactory', ...GREEN }
    }
    if (system.age_source != null && system.age_source !== 'inspection') return null
    return { label: 'Inspection unknown', ...NEUTRAL }
}

/** "Needs review" when the API raised a high or medium flag. */
export function getReviewBadge(system: SystemStatusInput): StatusBadge | null {
    const flags = (system.review_flags ?? []).filter(f => f.severity !== 'low')
    if (!flags.length) return null
    return { label: 'Needs review', ...(flags.some(f => f.severity === 'high') ? RED : AMBER) }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2025-06-30" -> "Jun 30, 2025" (no time zone shift). */
export function formatIsoDate(iso: string | null | undefined): string | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
    if (!m) return null
    return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`
}

function years(value: number): string {
    const rounded = Math.round(value * 10) / 10
    return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)} yr${rounded === 1 ? '' : 's'}`
}

const SOURCE_LABEL: Record<string, string> = {
    inspector_estimate: "the inspector's estimate",
    configured_lifespan: 'the lifespan rule',
    verified_replacement: 'the verified replacement',
}

const IGNORED_LABEL: Record<string, string> = {
    rejected: 'rejected in review',
    superseded_by_replacement: 'replaced since the inspection',
    newer_age_anchor: 'a newer age replaces it',
    qualitative_only: 'no number given',
}

function inspectorAmount(system: SystemStatusInput): string | null {
    const range = system.inspector_remaining_life_range
    if (system.inspector_remaining_life_precision === 'range' && range && range.length === 2) {
        const [low, high] = range
        return `${Number.isInteger(low) ? low : low.toFixed(1)}–${years(high)}`
    }
    if (system.inspector_remaining_life_years != null) {
        const approx = system.inspector_remaining_life_precision === 'approximate' ? 'about ' : ''
        return `${approx}${years(system.inspector_remaining_life_years)}`
    }
    return null
}

/**
 * The inspector's remaining-life estimate, the lifespan rule's, and which of
 * them drives the alerts, e.g.
 *   inspector: "Inspector: 5 yrs left on Jun 30, 2025 (about 3.6 yrs now)"
 *   lifecycle: "Lifespan rule: about 15.6 yrs left"
 *   schedule:  "Alerts follow the inspector's estimate: Tier 1 Jun 30, 2027 · Tier 2 Jun 30, 2030"
 * A statement with no number ("near end of life") is quoted and never scheduled on.
 * Null when the report gave no estimate.
 */
export function formatRemainingLife(system: SystemStatusInput): { inspector: string, lifecycle: string | null, schedule: string | null } | null {
    if (system.inspection_superseded) return null
    const amount = inspectorAmount(system)
    const qualitative = system.inspector_remaining_life_qualitative
    if (amount == null && !qualitative) return null
    const when = formatIsoDate(system.inspector_remaining_life_as_of) ?? 'the inspection date'
    let inspector: string
    if (amount != null) {
        const now = system.inspector_remaining_life_now
        const projected = now == null ? '' : now <= 0 ? ' (elapsed now)' : ` (about ${years(now)} now)`
        inspector = `Inspector: ${amount} left on ${when}${projected}`
    } else {
        inspector = `Inspector on ${when}: "${qualitative}" (no number given)`
    }
    const status = system.remaining_life_verification_status
    if (status === 'conflict') inspector += ' · conflicting readings, choose one'
    else if (status === 'rejected') inspector += ' · rejected in review'
    const remaining = system.lifecycle_remaining_years
    const source = system.effective_lifecycle_source
    const tiers = [system.tier1_date && `Tier 1 ${formatIsoDate(system.tier1_date)}`,
        system.tier2_date && `Tier 2 ${formatIsoDate(system.tier2_date)}`].filter(Boolean).join(' · ')
    let schedule: string | null = null
    if (source && SOURCE_LABEL[source]) {
        schedule = `Alerts follow ${SOURCE_LABEL[source]}${tiers ? `: ${tiers}` : ''}`
        const ignored = system.inspector_estimate_ignored_reason
        if (source !== 'inspector_estimate' && ignored && IGNORED_LABEL[ignored]) {
            schedule += ` (inspector estimate not used: ${IGNORED_LABEL[ignored]})`
        }
    }
    return {
        inspector,
        lifecycle: remaining == null ? null : remaining <= 0
            ? 'Lifespan rule: past its configured lifespan'
            : `Lifespan rule: about ${years(remaining)} left`,
        schedule,
    }
}

/** "7 mo / 8 Yrs", "6 / 10 Yrs"; no lifespan rule shows the age alone. */
export function formatAge(currentAge: number | null, lifespanMax: number | string | null): string {
    let agePart: string
    if (currentAge == null) agePart = '?'
    else if (currentAge < 1) agePart = `${Math.max(1, Math.round(currentAge * 12))} mo`
    else agePart = `${Math.round(currentAge)}`
    if (lifespanMax === 0 || lifespanMax === '0') return currentAge != null && currentAge >= 1 ? `${agePart} Yrs` : agePart
    return `${agePart} / ${lifespanMax ?? '?'} Yrs`
}

export function formatSystemType(type: string): string {
    if (type === 'hvac') return 'HVAC'
    if (type === 'roof_flat') return 'Roof Flat (Membrane)'
    return type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}
