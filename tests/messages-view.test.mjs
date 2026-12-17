import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'

const ts = createRequire(import.meta.url)('typescript')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// The real lib/messages-view.ts: type-only imports, so it loads on its own.
function loadView() {
    const module = { exports: {} }
    const code = ts.transpileModule(readFileSync(resolve(root, 'lib/messages-view.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText
    vm.runInNewContext(code, { module, exports: module.exports, URLSearchParams, require: dep => { throw new Error(`runtime import ${dep}`) } })
    return module.exports
}

const view = loadView()
const plain = value => JSON.parse(JSON.stringify(value))
const ids = list => plain(list.map(item => item.item_id))

const item = (id, outreach_on, extra = {}) => ({
    item_id: id, property_id: `p-${id}`, address: `${id} Main St`, homeowner: `Client ${id}`, outreach_on,
    kind: 'check_in', title: 'Relationship Check-In', trigger: null, priority: 6, reason: null, overdue: false, new: false, ...extra,
})

const today = '2026-12-11'

test('the queue groups overdue, this week and later, oldest first, without duplicates', () => {
    const carried = item('carried', '2026-11-20', { overdue: true })
    const month = {
        overdue_items: [carried],
        items: [
            item('later', '2026-12-24'),
            item('week-b', '2026-12-17', { priority: 2 }),
            item('week-a', '2026-12-17', { priority: 1 }),
            item('past', '2026-12-04'),
            item('today', '2026-12-11'),
            carried,
        ],
    }
    const groups = view.groupQueue(month, today)
    assert.deepEqual(ids(groups.overdue), ['carried', 'past'])
    assert.deepEqual(ids(groups.thisWeek), ['today', 'week-a', 'week-b'])
    assert.deepEqual(ids(groups.later), ['later'])
    assert.equal(view.dueCount(groups), 5)
    assert.deepEqual(ids(view.queueOrder(groups)), ['carried', 'past', 'today', 'week-a', 'week-b', 'later'])
})

test('the queue leaves out messages marked sent this session and filters by type', () => {
    const month = { items: [item('a', '2026-12-12'), item('b', '2026-12-13', { kind: 'anniversary' }), item('c', '2026-12-14')] }
    const groups = view.groupQueue(month, today, { exclude: new Set(['a']) })
    assert.deepEqual(ids(view.queueOrder(groups)), ['b', 'c'])
    const anniversaries = view.groupQueue(month, today, { kind: 'anniversary' })
    assert.deepEqual(ids(view.queueOrder(anniversaries)), ['b'])
    assert.deepEqual(plain(view.typeOptions(month.items)), [
        { value: 'anniversary', label: 'Anniversary' },
        { value: 'check_in', label: 'Check-in' },
    ])
})

test('due chips say overdue, today or the date, in words as well as colour', () => {
    assert.deepEqual(plain(view.dueChip({ outreach_on: '2026-12-10', overdue: false }, today)), { tone: 'red', label: 'Overdue · due Thu, Dec 10' })
    assert.deepEqual(plain(view.dueChip({ outreach_on: today, overdue: false }, today)), { tone: 'amber', label: 'Due today' })
    assert.deepEqual(plain(view.dueChip({ outreach_on: '2026-12-14', overdue: false }, today)), { tone: 'gray', label: 'Due Mon, Dec 14' })
    assert.equal(view.queueDate({ outreach_on: today }, today), 'Today')
    assert.equal(view.queueDate({ outreach_on: '2026-12-14' }, today), 'Dec 14')
})

test('after Mark sent the next message is selected, else the one before', () => {
    assert.equal(view.nextAfterRemoval(['a', 'b', 'c'], 'b'), 'c')
    assert.equal(view.nextAfterRemoval(['a', 'b', 'c'], 'c'), 'b')
    assert.equal(view.nextAfterRemoval(['a'], 'a'), null)
    assert.equal(view.stepSelection(['a', 'b', 'c'], 'b', 1), 'c')
    assert.equal(view.stepSelection(['a', 'b', 'c'], 'c', 1), 'c')
    assert.equal(view.stepSelection(['a', 'b', 'c'], 'a', -1), 'a')
    assert.equal(view.stepSelection(['a', 'b', 'c'], null, 1), 'a')
})

test('the URL view defaults to Upcoming', () => {
    assert.equal(view.parseView(null), 'upcoming')
    assert.equal(view.parseView('client'), 'client')
    assert.equal(view.parseView('sent'), 'sent')
    assert.equal(view.parseView('bogus'), 'upcoming')
})

test('clients group by homeowner, overdue clients first, then by their next date', () => {
    const groups = view.clientGroups([
        item('a1', '2026-12-20', { homeowner: 'Ana Ruiz' }),
        item('b1', '2026-12-15', { homeowner: 'Ben Ode' }),
        item('a2', '2026-12-05', { homeowner: 'ana ruiz ', overdue: true }),
        item('n1', '2026-12-18', { homeowner: '' }),
    ], today)
    assert.deepEqual(plain(groups.map(g => [g.name, ids(g.items), g.next, g.overdue])), [
        ['ana ruiz', ['a2', 'a1'], '2026-12-05', 1],
        ['Ben Ode', ['b1'], '2026-12-15', 0],
        ['n1 Main St', ['n1'], '2026-12-18', 0],
    ])
})

test('two-step is a system alert with contractor recommendations', () => {
    assert.equal(view.isTwoStep({ recommendations_available: true, kind: 'system_alert' }), true)
    assert.equal(view.isTwoStep({ recommendations_available: true, kind: 'maintenance' }), false)
    assert.equal(view.isTwoStep({ recommendations_available: false, kind: 'system_alert' }), false)
    assert.equal(view.pluralTrade('HVAC contractor'), 'HVAC contractors')
    assert.equal(view.pluralTrade(null), 'contractors')
})

test('names: initials and first names, with fallbacks', () => {
    assert.equal(view.initials('Maria Santos'), 'MS')
    assert.equal(view.initials('Cher'), 'CH')
    assert.equal(view.initials('  '), '?')
    assert.equal(view.clientFirstName('Maria Santos'), 'Maria')
    assert.equal(view.clientFirstName(''), 'the client')
})

test('sent lists newest first, this session ahead of the server, without duplicates', () => {
    const sent = (id, contacted_on, recorded_at = `${contacted_on}T12:00:00Z`) => ({ item_id: id, property_id: 'p', address: '', homeowner: '', title: '', kind: 'check_in', outreach_on: null, month: '2026-12', contacted_on, recorded_at })
    const list = view.sentList([sent('a', '2026-12-01'), sent('b', '2026-12-09')], [sent('b', '2026-12-11', '2026-12-11T15:00:00Z'), sent('c', '2026-12-11', '2026-12-11T16:00:00Z')])
    assert.deepEqual(plain(list.map(i => [i.item_id, i.contacted_on])), [['c', '2026-12-11'], ['b', '2026-12-11'], ['a', '2026-12-01']])
    assert.deepEqual(plain(view.monthProgress('2026-12', 4, [{ month: '2026-12' }, { month: '2026-11' }])), { sent: 1, total: 5 })
    assert.equal(view.monthRange('2026-12'), 'Dec 1 – 31, 2026')
    assert.equal(view.monthRange('2027-02'), 'Feb 1 – 28, 2027')
})

test('a property this month: scheduled, next after the selected one, and the last contact', () => {
    const pending = [item('x1', '2026-12-12', { property_id: 'p' }), item('x2', '2026-12-20', { property_id: 'p' }), item('y', '2026-12-13')]
    const sent = [{ property_id: 'p', month: '2026-12', contacted_on: '2026-12-03' }, { property_id: 'p', month: '2026-11', contacted_on: '2026-11-20' }]
    assert.deepEqual(plain(view.propertyMonth(pending, sent, 'p', 'x1', '2026-12')), { scheduled: 2, nextAfter: '2026-12-20', contactedOn: '2026-12-03' })
    assert.deepEqual(plain(view.propertyMonth(pending, [], 'p', 'x2', '2026-12')), { scheduled: 2, nextAfter: null, contactedOn: null })
})

test('system age chips: red past typical life, amber near it', () => {
    assert.equal(view.systemAgeTone({ current_age: 16, lifespan_min: 15 }), 'red')
    assert.equal(view.systemAgeTone({ current_age: 12.2, lifespan_min: 15 }), 'amber')
    assert.equal(view.yearsLabel(12.24), '12.2 yrs')
})

test('calendar: an all-day .ics event and a Google Calendar link', () => {
    const ics = view.icsEvent({ uid: 'item-1', title: "Maria's 3-year home anniversary", day: '2026-12-31', description: 'Send the card, today; now', now: new Date('2026-12-11T10:20:30Z') })
    assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/)
    assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/)
    assert.match(ics, /DTSTAMP:20261211T102030Z\r\n/)
    assert.match(ics, /DESCRIPTION:Send the card\\, today\\; now\r\n/)
    const url = new URL(view.googleCalendarUrl({ title: 'Anniversary', day: '2026-12-31', details: 'Card' }))
    assert.equal(url.searchParams.get('dates'), '20261231/20270101')
    assert.equal(url.searchParams.get('action'), 'TEMPLATE')
})
