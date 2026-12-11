import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'

const ts = createRequire(import.meta.url)('typescript')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// The real lib/dashboard-view.ts: type-only imports, so it loads on its own.
function loadView() {
    const module = { exports: {} }
    const code = ts.transpileModule(readFileSync(resolve(root, 'lib/dashboard-view.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    vm.runInNewContext(code, { module, exports: module.exports, require: dep => { throw new Error(`runtime import ${dep}`) } })
    return module.exports
}

const view = loadView()
const plain = value => JSON.parse(JSON.stringify(value))

const item = (id, outreach_on, extra = {}) => ({
    item_id: id, property_id: `p-${id}`, address: `${id} Main St`, homeowner: `Client ${id}`, outreach_on,
    kind: 'check_in', title: 'Relationship Check-In', trigger: null, priority: 6, reason: null, overdue: false, new: false, ...extra,
})

test('the week runs from today through the next six days, and into next month', () => {
    assert.deepEqual(plain(view.monthsForWeek('2026-12-11')), ['2026-12'])
    assert.deepEqual(plain(view.monthsForWeek('2026-12-28')), ['2026-12', '2027-01'])
    assert.equal(view.addDays('2026-12-28', 6), '2027-01-03')
    assert.equal(view.daysBetween('2026-12-11', '2026-12-08'), -3)
})

test('buildWeek keeps overdue and next-7-day messages, oldest first, without duplicates', () => {
    const today = '2026-12-11'
    const week = view.buildWeek([
        { month: '2026-12', items: [item('old', '2026-11-20', { overdue: true })] },
        { month: '2026-12', items: [item('far', '2026-12-18'), item('soon', '2026-12-14'), item('today', '2026-12-11'), item('late', '2026-12-08'), item('soon', '2026-12-14')] },
        { month: '2027-01', items: [item('jan', '2027-01-02')] },
    ], today)
    assert.deepEqual(plain(week.map(m => m.id)), ['old', 'late', 'today', 'soon'])
    assert.deepEqual(plain(week.map(m => m.due.label)), ['Overdue · 21 days', 'Overdue · 3 days', 'Today', 'In 3 days'])
    assert.deepEqual(plain(week.map(m => m.due.tone)), ['red', 'red', 'amber', 'amber'])
    assert.equal(week[0].month, '2026-12')
    assert.equal(week[1].dateLabel, 'December 8, overdue')
    assert.equal(week[3].dateLabel, 'December 14, in 3 days')
    assert.equal(week[3].monthShort, 'Dec')
    assert.equal(week[3].dayOfMonth, 14)
    assert.equal('priority' in week[0], false)
})

test('type chips: kind label, red "· Critical" at priority 1', () => {
    assert.deepEqual(plain(view.typeChip('check_in', 6)), { tone: 'blue', label: 'Check-in' })
    assert.deepEqual(plain(view.typeChip('system_alert', 3)), { tone: 'gray', label: 'System alert' })
    assert.deepEqual(plain(view.typeChip('system_alert', 1)), { tone: 'red', label: 'System alert · Critical' })
    assert.deepEqual(plain(view.typeChip('brand_new_kind', null)), { tone: 'gray', label: 'Update' })
    assert.equal(view.dueChip('2026-12-12', '2026-12-11', false).label, 'In 1 day')
    assert.equal(view.dueChip('2026-12-10', '2026-12-11', true).label, 'Overdue · 1 day')
})

test('sent this week counts contacts from the last seven days only', () => {
    const contacted = ['2026-12-11', '2026-12-05', '2026-12-04', '2026-11-30', 'bad'].map((contacted_on, i) => ({ item_id: String(i), contacted_on }))
    assert.equal(view.sentThisWeek(contacted, '2026-12-11'), 2)
    assert.equal(view.sentThisWeek(undefined, '2026-12-11'), 0)
})

test('needs attention: critical first, grouped by property for phones', () => {
    const sys = (id, tier, pct, extra = {}) => ({ system_id: id, system_type: 'hvac', name: null, alert_tier: tier, current_age: 14, lifespan_min: 12, percentage_used: pct, action_label: 'Replace soon', timeframe: 'Overdue — replace now', ...extra })
    const properties = [
        { property_id: 'a', property_name: 'A', address: '1 A St', location: 'Tampa, FL', client_name: 'Ann', flagged_systems: [sys('a1', 'Tier 1', 90)] },
        { property_id: 'b', property_name: 'B', address: '2 B St', location: 'Tampa, FL', client_name: 'Bob', flagged_systems: [sys('b1', 'Tier 1', 70), sys('b2', 'Tier 2', 60, { name: 'HVAC Unit 2', system_type: 'water_heater' })] },
    ]
    const items = view.attentionItems(properties)
    assert.deepEqual(plain(items.map(i => i.system.system_id)), ['b2', 'a1', 'b1'])
    assert.equal(items[0].issue, 'HVAC Unit 2 · Replace soon')
    assert.equal(items[1].issue, 'HVAC · Replace soon')
    assert.equal(view.flaggedSystemCount(properties), 3)
    const grouped = view.attentionProperties(properties)
    assert.deepEqual(plain(grouped.map(g => [g.property.property_id, g.systemCount, g.critical])), [['b', 2, true], ['a', 1, false]])
    assert.equal(view.systemsOverdueLabel(1), '1 system overdue')
    assert.equal(view.systemsOverdueLabel(2), '2 systems overdue')
})

test('money and dates', () => {
    assert.equal(view.formatGain(78_200), '+$78.2K')
    assert.equal(view.formatGain(78_000), '+$78K')
    assert.equal(view.formatGain(1_250_000), '+$1.3M')
    assert.equal(view.formatGain(999_990), '+$1M')
    assert.equal(view.formatGain(950), '+$950')
    assert.equal(view.totalGain([{ appreciation_amount: 50_000 }, { appreciation_amount: 28_200 }]), 78_200)
    assert.equal(view.boughtLabel('2019-03-14'), 'Bought Mar 2019')
    assert.equal(view.boughtLabel('03/14/2019'), 'Bought 03/14/2019')
    assert.equal(view.boughtLabel(''), null)
    assert.equal(view.firstName('  Jane  & Tom Doe'), 'Jane')
})

test('alerts: newest first, priority chips say the level', () => {
    const alerts = [{ message_id: 'a', scheduled_for: '2026-12-01T10:00:00Z' }, { message_id: 'b', scheduled_for: '2026-12-09T10:00:00Z' }, { message_id: 'c', scheduled_for: '2026-11-01T10:00:00Z' }]
    assert.deepEqual(plain(view.recentAlerts(alerts, 2).map(a => a.message_id)), ['b', 'a'])
    assert.deepEqual(plain(view.priorityChip(1)), { tone: 'red', label: 'High' })
    assert.deepEqual(plain(view.priorityChip(2)), { tone: 'amber', label: 'Medium' })
    assert.deepEqual(plain(view.priorityChip(3)), { tone: 'gray', label: 'Low' })
})
