import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'

const ts = createRequire(import.meta.url)('typescript')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function loadStatus() {
    const module = { exports: {} }
    const code = ts.transpileModule(readFileSync(resolve(root, 'lib/system-status.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    vm.runInNewContext(code, { module, exports: module.exports })
    return module.exports
}

const s = loadStatus()

test('unknown age is never "Good"', () => {
    // 1874 Cameo Way: electrical, pool and tile roof showed "Good" with no age.
    for (const system of [
        { age_unknown: true, percentage_used: null, lifespan_min: 30 },
        { age_unknown: false, percentage_used: null, lifespan_min: 30 },
        { lifecycle_status: 'unknown', percentage_used: null },
        { lifecycle_status: 'remaining_life_unknown', percentage_used: null, effective_lifecycle_source: 'remaining_life_unknown' },
    ]) {
        assert.equal(s.getLifecycleBadge(system).label, 'Age unknown')
    }
    assert.equal(s.getProgressBarColor(null), 'bg-gray-300')
})

test('known ages keep the 50/75/90 thresholds', () => {
    const label = pct => s.getLifecycleBadge({ age_unknown: false, percentage_used: pct, lifespan_min: 10 }).label
    assert.deepEqual([0, 49.9, 50, 74.9, 75, 89.9, 90, 140].map(label),
        ['Good', 'Good', 'Fair', 'Fair', 'Warning', 'Warning', 'Critical', 'Critical'])
})

test('a system with no lifespan rule is not given a percentage status', () => {
    assert.equal(s.getLifecycleBadge({ age_unknown: false, percentage_used: null, lifespan_min: 0 }).label, 'No lifespan rule')
    assert.equal(s.getLifecycleBadge({ lifecycle_status: 'no_lifespan_rule', percentage_used: null }).label, 'No lifespan rule')
    assert.equal(s.formatAge(12.4, 0), '12 Yrs')
    assert.equal(s.formatAge(null, 0), '?')
})

test('inspection condition is shown separately from lifecycle', () => {
    assert.equal(s.getInspectionBadge({ inspection_condition: 'unsatisfactory', percentage_used: 10 }).label, 'Inspection: Unsatisfactory')
    assert.equal(s.getInspectionBadge({ inspection_condition: 'satisfactory', percentage_used: null }).label, 'Inspection: Satisfactory')
    assert.equal(s.getInspectionBadge({ inspection_condition: 'deficient', percentage_used: null }).label, 'Inspection: Deficiency noted')
    assert.equal(s.getInspectionBadge({ inspection_status: 'not_inspected', inspection_condition: 'not_assessed', percentage_used: null }).label,
        'Not assessed at inspection')
    // Report-sourced with nothing recorded: say so, never imply it was inspected.
    assert.equal(s.getInspectionBadge({ inspection_condition: 'unknown', age_source: 'inspection', percentage_used: null }).label,
        'Inspection unknown')
    assert.equal(s.getInspectionBadge({ percentage_used: null }).label, 'Inspection unknown')       // legacy row
    // Added by a person, or replaced after the inspection: the report does not describe it.
    assert.equal(s.getInspectionBadge({ inspection_condition: null, age_source: 'manual', percentage_used: null }), null)
    assert.equal(s.getInspectionBadge({ inspection_condition: 'unsatisfactory', inspection_superseded: true, percentage_used: 10 }), null)
    // A young roof in poor condition: lifecycle "Good", inspection "Unsatisfactory", both visible.
    const roof = { age_unknown: false, percentage_used: 20, lifespan_min: 25, inspection_condition: 'unsatisfactory' }
    assert.equal(s.getLifecycleBadge(roof).label, 'Good')
    assert.equal(s.getInspectionBadge(roof).label, 'Inspection: Unsatisfactory')
})

test('age and type formatting', () => {
    assert.equal(s.formatAge(0.6, 8), '7 mo / 8 Yrs')
    assert.equal(s.formatAge(6.4, 10), '6 / 10 Yrs')
    assert.equal(s.formatAge(null, 20), '? / 20 Yrs')
    assert.equal(s.formatSystemType('roof_flat'), 'Roof Flat (Membrane)')
    assert.equal(s.formatSystemType('hvac'), 'HVAC')
    assert.equal(s.formatSystemType('pool_equipment'), 'Pool Equipment')
})

test('lifecycle labels are prefixed so they are not read as inspection results', () => {
    const badge = pct => s.lifecycleBadgeLabel(s.getLifecycleBadge({ age_unknown: false, percentage_used: pct, lifespan_min: 12 }))
    assert.equal(badge(53.7), 'Lifecycle: Fair')                    // Cameo HVAC 6.4 / 12
    assert.equal(badge(10), 'Lifecycle: Good')
    assert.equal(s.lifecycleBadgeLabel(s.getLifecycleBadge({ age_unknown: true, percentage_used: null })), 'Age unknown')
})

test('1874 Cameo Way tile roof: unsatisfactory inspection is not hidden by lifecycle "Fair"', () => {
    const roof = {
        age_unknown: false, percentage_used: 55.5, lifespan_min: 35, age_source: 'inspection',
        inspection_condition: 'unsatisfactory',
        inspector_remaining_life_years: 5, inspector_remaining_life_as_of: '2025-06-30',
        inspector_remaining_life_now: 3.56, lifecycle_remaining_years: 15.56,
        review_flags: [
            { code: 'inspection_unsatisfactory', severity: 'high', message: 'Inspector rated this unsatisfactory on Jun 30, 2025' },
            { code: 'inspector_life_shorter_than_lifecycle', severity: 'medium', message: '...' },
        ],
    }
    assert.equal(s.lifecycleBadgeLabel(s.getLifecycleBadge(roof)), 'Lifecycle: Fair')
    assert.equal(s.getInspectionBadge(roof).label, 'Inspection: Unsatisfactory')
    const review = s.getReviewBadge(roof)
    assert.equal(review.label, 'Needs review')
    assert.match(review.textColor, /red/)
    assert.deepEqual({ ...s.formatRemainingLife(roof) }, {
        inspector: 'Inspector: 5 yrs left on Jun 30, 2025 (about 3.6 yrs now)',
        lifecycle: 'Lifespan rule: about 15.6 yrs left',
        schedule: null,
    })
})

test('1874 Cameo Way: the inspector estimate drives the lifecycle and the alert dates', () => {
    // As the API returns it on Dec 7, 2026: tile roof age 18 on Jun 30, 2025, inspector RUL 5.
    const tile = {
        age_unknown: false, percentage_used: 84.3, lifespan_min: 35, lifecycle_status: 'within_lifespan',
        inspection_condition: 'unsatisfactory', effective_lifecycle_source: 'inspector_estimate',
        effective_remaining_life_years: 3.57, inspector_remaining_life_years: 5, inspector_remaining_life_precision: 'exact',
        inspector_remaining_life_as_of: '2025-06-30', inspector_remaining_life_now: 3.57, lifecycle_remaining_years: 15.57,
        tier1_date: '2027-06-30', tier2_date: '2030-06-30', estimated_lifecycle_end_date: '2030-06-30',
    }
    assert.equal(s.lifecycleBadgeLabel(s.getLifecycleBadge(tile)), 'Lifecycle: Fair')
    assert.deepEqual({ ...s.formatRemainingLife(tile) }, {
        inspector: 'Inspector: 5 yrs left on Jun 30, 2025 (about 3.6 yrs now)',
        lifecycle: 'Lifespan rule: about 15.6 yrs left',
        schedule: "Alerts follow the inspector's estimate: Tier 1 Jun 30, 2027 · Tier 2 Jun 30, 2030",
    })
    // TPO roof: age unknown, no lifespan rule, but the inspector's 5 years still give a lifecycle.
    const tpo = { ...tile, age_unknown: true, percentage_used: null, lifespan_min: 0, lifecycle_remaining_years: null,
        inspection_condition: 'satisfactory' }
    assert.equal(s.lifecycleBadgeLabel(s.getLifecycleBadge(tpo)), 'Lifecycle: Fair')
    assert.equal(s.formatRemainingLife(tpo).lifecycle, null)
    assert.match(s.formatRemainingLife(tpo).schedule, /Tier 2 Jun 30, 2030/)
})

test('inspector estimate badge follows the alert tiers, not the percentage', () => {
    const badge = (left, status = 'within_lifespan') => s.getLifecycleBadge({ age_unknown: true, percentage_used: null,
        effective_lifecycle_source: 'inspector_estimate', effective_remaining_life_years: left, lifecycle_status: status }).label
    assert.deepEqual([12, 5.5, 4, 3, 0.5, 0, -1].map(left => badge(left)),
        ['Good', 'Good', 'Fair', 'Warning', 'Warning', 'Critical', 'Critical'])
    assert.equal(badge(4, 'budgeting'), 'Warning')
    // Without an applied estimate, an unknown age stays "Age unknown".
    assert.equal(s.getLifecycleBadge({ age_unknown: true, percentage_used: null, effective_lifecycle_source: 'remaining_life_unknown',
        effective_remaining_life_years: null }).label, 'Age unknown')
})

test('ranges, statements without a number, conflicts and rejected estimates', () => {
    const base = { percentage_used: null, inspector_remaining_life_as_of: '2025-10-14' }
    assert.equal(s.formatRemainingLife({ ...base, inspector_remaining_life_years: 5, inspector_remaining_life_precision: 'range',
        inspector_remaining_life_range: [5, 7], inspector_remaining_life_now: 3.8 }).inspector,
        'Inspector: 5–7 yrs left on Oct 14, 2025 (about 3.8 yrs now)')
    assert.equal(s.formatRemainingLife({ ...base, inspector_remaining_life_years: 3, inspector_remaining_life_precision: 'approximate' }).inspector,
        'Inspector: about 3 yrs left on Oct 14, 2025')
    const statement = s.formatRemainingLife({ ...base, inspector_remaining_life_years: null, inspector_remaining_life_precision: 'qualitative',
        inspector_remaining_life_qualitative: 'nearing the end of its typical life expectancy', effective_lifecycle_source: 'configured_lifespan',
        inspector_estimate_ignored_reason: 'qualitative_only', tier1_date: '2027-10-14' })
    assert.equal(statement.inspector, 'Inspector on Oct 14, 2025: "nearing the end of its typical life expectancy" (no number given)')
    assert.equal(statement.schedule, 'Alerts follow the lifespan rule: Tier 1 Oct 14, 2027 (inspector estimate not used: no number given)')
    assert.match(s.formatRemainingLife({ ...base, inspector_remaining_life_years: 5, remaining_life_verification_status: 'conflict' }).inspector,
        /conflicting readings, choose one$/)
    assert.match(s.formatRemainingLife({ ...base, inspector_remaining_life_years: 5, remaining_life_verification_status: 'rejected',
        effective_lifecycle_source: 'configured_lifespan', inspector_estimate_ignored_reason: 'rejected' }).schedule,
        /^Alerts follow the lifespan rule \(inspector estimate not used: rejected in review\)$/)
})

test('review badge and remaining life edge cases', () => {
    assert.equal(s.getReviewBadge({ percentage_used: null, review_flags: [] }), null)
    assert.equal(s.getReviewBadge({ percentage_used: null, review_flags: [{ code: 'extraction_conflict', severity: 'low', message: '' }] }), null)
    assert.match(s.getReviewBadge({ percentage_used: null, review_flags: [{ code: 'x', severity: 'medium', message: '' }] }).textColor, /amber/)
    // TPO roof: no lifespan rule, inspector estimate only.
    assert.deepEqual({ ...s.formatRemainingLife({ percentage_used: null, inspector_remaining_life_years: 5,
        inspector_remaining_life_as_of: '2025-06-30', inspector_remaining_life_now: 3.56, lifecycle_remaining_years: null }) },
        { inspector: 'Inspector: 5 yrs left on Jun 30, 2025 (about 3.6 yrs now)', lifecycle: null, schedule: null })
    assert.equal(s.formatRemainingLife({ percentage_used: null, inspector_remaining_life_years: 1,
        inspector_remaining_life_as_of: '2024-01-02', inspector_remaining_life_now: -1.9 }).inspector,
        'Inspector: 1 yr left on Jan 2, 2024 (elapsed now)')
    assert.equal(s.formatRemainingLife({ percentage_used: null, inspector_remaining_life_years: null }), null)
    assert.equal(s.formatRemainingLife({ percentage_used: null, inspector_remaining_life_years: 5, inspection_superseded: true }), null)
    assert.equal(s.formatIsoDate('2025-10-14'), 'Oct 14, 2025')
    assert.equal(s.formatIsoDate(null), null)
})
