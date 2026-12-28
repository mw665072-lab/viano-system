import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'

const ts = createRequire(import.meta.url)('typescript')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const plain = value => JSON.parse(JSON.stringify(value))
function fixture(responses = []) {
    const calls = [], cache = new Map()
    const context = vm.createContext({
        console, AbortController, FormData, URLSearchParams, setTimeout, clearTimeout, Date,
        process: { env: { NEXT_PUBLIC_API_URL: 'https://backend.invalid' } },
        localStorage: { getItem: key => key === 'authToken' ? 'test-jwt' : null },
        sessionStorage: { getItem: () => null },
        window: { dispatchEvent() {} }, CustomEvent: class {},
        fetch: async (url, options) => {
            calls.push({ url, ...options })
            assert.ok(responses.length, 'Unexpected request')
            const { status = 200, body } = responses.shift()
            return { ok: status >= 200 && status < 300, status, json: async () => body }
        },
    })
    function load(name) {
        if (cache.has(name)) return cache.get(name)
        const module = { exports: {} }
        cache.set(name, module.exports)
        const code = ts.transpileModule(readFileSync(resolve(root, name), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
        new vm.Script(`(function(module, exports, require) {${code}\n})`).runInContext(context)(module, module.exports, dep => load(dep.replace('@/', '') + '.ts'))
        return module.exports
    }
    return { load, calls }
}
const review = (extra = {}) => ({
    property_id: 'exact-id', revision: 3, is_draft: true,
    identity: { client_name: 'Sam', address: '1 Main St', city: 'Tampa', state: 'FL', zip_code: '33602', inspection_date: null, last_sale_date: '2020-03-04T00:00:00', last_sale_price: 250000 },
    reviewed_systems: [], improvements: [], credits: { status: 'unanswered', types: [] }, interests: [],
    documents: [], jobs: [], ...extra,
})

test('unchanged sale facts are omitted; scalar clearing and empty collections are explicit', () => {
    const { formFromReview, buildDraftPatch } = fixture().load('lib/onboarding.ts')
    const baseline = review({ interests: [{ category_id: 'sports', node_id: 'sports.football', label: 'Football', source: 'agent' }] })
    const form = formFromReview(baseline)
    assert.deepEqual(plain(buildDraftPatch(form, baseline)), { expected_revision: 3 })
    form.address = ''; form.interests = []
    assert.deepEqual(plain(buildDraftPatch(form, baseline)), { expected_revision: 3, address: null, interests: [] })
})

test('strict inputs exclude server metadata without losing private improvement details', () => {
    const { inputFields, formFromReview } = fixture().load('lib/onboarding.ts')
    const form = formFromReview(review({
        reviewed_systems: [{ system_key: 'd:0', system_type: 'hvac', name: '', brand: '', age_at_inspection: null, review_status: 'reviewed' }],
        improvements: [{ improvement_id: 'i', category: 'hvac', work_type: 'replacement', scope: 'full', installed_year: 2022, notes: 'Private', estimated_value: '123.45', source: 'agent', private: true }],
        interests: [{ category_id: 'pets', node_id: 'pets.dogs', pet_name: 'Max', label: 'Dogs', matchable: true, metadata: {}, catalog_version: 'v1' }],
    }))
    const output = plain(inputFields(form))
    assert.deepEqual(output.interests, [{ category_id: 'pets', node_id: 'pets.dogs', pet_name: 'Max' }])
    assert.equal(output.improvements[0].notes, 'Private')
    assert.equal(output.improvements[0].estimated_value, '123.45')
    assert.equal(output.improvements[0].source, undefined)
    assert.equal(output.reviewed_systems[0].review_status, undefined)
})

test('explicit rebase keeps locally changed sections and adopts unrelated server changes', () => {
    const { rebaseDraft, formFromReview, buildDraftPatch } = fixture().load('lib/onboarding.ts')
    const baseline = review(), local = { ...formFromReview(baseline), client_name: 'My edit' }
    const latest = review({ revision: 5, identity: { ...baseline.identity, client_name: 'Other edit', city: 'Miami' } })
    const result = rebaseDraft(local, baseline, latest)
    assert.equal(result.client_name, 'My edit'); assert.equal(result.city, 'Miami')
    assert.deepEqual(plain(buildDraftPatch(result, latest)), { expected_revision: 5, client_name: 'My edit' })
})

test('manual undated properties can confirm; ages require dates and units require distinct names', () => {
    const { validateDraft, formFromReview } = fixture().load('lib/onboarding.ts')
    const form = formFromReview(review())
    assert.deepEqual(plain(validateDraft(form, true)), [])
    form.reviewed_systems = [{ system_key: 'a', system_type: 'hvac', name: 'Upstairs', brand: '', age_at_inspection: 2 }, { system_key: 'b', system_type: 'hvac', name: ' upstairs ', brand: '', age_at_inspection: null }]
    assert.match(validateDraft(form).join(' '), /requires an inspection date/)
    assert.match(validateDraft(form).join(' '), /distinct unit names/)
    form.reviewed_systems[1].name = 'Downstairs'; form.inspection_date = '2024-01-01'
    assert.deepEqual(plain(validateDraft(form)), [])
})

test('improvement validation catches missing scope, orphan unit targets and fractional years', () => {
    const { validateDraft, formFromReview } = fixture().load('lib/onboarding.ts')
    const form = formFromReview(review({ improvements: [{ category: 'other', work_type: 'replacement', installed_year: 2020.5, system_key: 'removed' }] }))
    const errors = validateDraft(form).join(' ')
    for (const phrase of ['custom improvement', 'full or partial', 'valid installation year', 'existing system']) assert.ok(errors.includes(phrase))
})

test('interest selections deduplicate without inferring parents, while custom raw text survives', () => {
    const { addInterest } = fixture().load('lib/onboarding.ts')
    const football = { category_id: 'sports', node_id: 'sports.team', parent_id: 'sports.football' }
    let values = addInterest([], football)
    values = addInterest(values, { ...football, label: 'Team' })
    assert.equal(values.length, 1)
    values = addInterest(values, { category_id: 'sports', parent_id: 'sports.football', custom_text: '  Local Team  ' })
    values = addInterest(values, { category_id: 'sports', parent_id: 'sports.football', custom_text: 'local team' })
    assert.equal(values.length, 2); assert.equal(values[1].custom_text, '  Local Team  ')
    assert.ok(!values.some(value => value.node_id === 'sports.football'))
})

test('upload uses multipart JWT and exact returned IDs, attaching second reports to the same property', async () => {
    const result = { property_id: 'p', job_id: 'job-exact', upload_id: 'u', status: 'pending' }
    const f = fixture([{ status: 202, body: result }])
    assert.equal(await f.load('lib/api.ts').onboardingAPI.upload(new File(['pdf'], 'report.pdf'), '4point', 'p/id'), result)
    const call = f.calls[0], url = new URL(call.url)
    assert.equal(url.searchParams.get('property_id'), 'p/id'); assert.equal(url.searchParams.get('doc_type'), '4point')
    assert.equal(call.headers.Authorization, 'Bearer test-jwt'); assert.equal(call.headers['Content-Type'], undefined)
    assert.equal(call.body.get('file').name, 'report.pdf'); assert.equal(f.calls.length, 1)
})

test('create, patch, confirm, later edits and rebuilds use the new contracts without starting another process', async () => {
    const f = fixture(Array.from({ length: 5 }, () => ({ body: {} })))
    const api = f.load('lib/api.ts').onboardingAPI
    await api.create(); await api.save('p/id', { expected_revision: 3, client_name: 'Edited' })
    await api.confirm('p/id', { expected_revision: 4, confirm_conflict: true })
    await api.updateDetails('p/id', { expected_revision: 5, interests: [] })
    await api.rebuildTimeline('p/id', 6, ['doc'], '2026-11-20')
    assert.deepEqual(f.calls.map(call => call.method), ['POST', 'PATCH', 'POST', 'PATCH', 'POST'])
    assert.match(f.calls[0].url, /\/drafts$/); assert.match(f.calls[1].url, /p%2Fid\/draft$/)
    assert.deepEqual(JSON.parse(f.calls[2].body), { expected_revision: 4, confirm_conflict: true })
    assert.match(f.calls[3].url, /p%2Fid\/details$/); assert.deepEqual(JSON.parse(f.calls[3].body), { expected_revision: 5, interests: [] })
    assert.match(f.calls[4].url, /p%2Fid\/rebuild-timeline$/)
    assert.deepEqual(JSON.parse(f.calls[4].body), { expected_revision: 6, document_ids: ['doc'], inspection_date: '2026-11-20' })
    assert.ok(f.calls.every(call => !call.url.includes('/process/')))
})

test('stale, ownership and quota responses retain their revision and explicit override information', async () => {
    for (const [status, detail] of [[409, { code: 'stale_revision', current_revision: 7 }], [409, { conflict: true, can_override: true, revision: 8, message: 'Existing plan' }], [402, { message: 'Plan limit', revision: 9 }]]) {
        const f = fixture([{ status, body: { detail } }]), { onboardingAPI, ApiError } = f.load('lib/api.ts')
        await assert.rejects(onboardingAPI.confirm('p', { expected_revision: 3 }), err => err instanceof ApiError && err.status === status && err.detail === detail)
    }
})

test('GET polling and explicit retry track the replacement job ID', async () => {
    const f = fixture([{ body: { job_id: 'old', status: 'failed' } }, { status: 202, body: { job_id: 'new', status: 'pending' } }])
    const api = f.load('lib/api.ts').onboardingAPI, controller = new AbortController()
    await api.getJob('old', controller.signal)
    assert.equal((await api.retryJob('old')).job_id, 'new')
    assert.equal(f.calls[0].signal, controller.signal); assert.ok(!f.calls[0].method || f.calls[0].method === 'GET')
    assert.match(f.calls[1].url, /old\/retry$/); assert.equal(f.calls[1].method, 'POST')
})

test('job watcher finishes at terminal state, ignores late aborted responses, and bounds polling', async () => {
    const { watchOnboardingJob } = fixture().load('lib/onboarding.ts')
    const states = [], queue = ['pending', 'running', 'completed']
    assert.equal(await watchOnboardingJob(async () => ({ status: queue.shift() }), job => states.push(job.status), new AbortController().signal, async () => {}), 'terminal')
    assert.deepEqual(states, ['pending', 'running', 'completed'])
    const controller = new AbortController()
    assert.equal(await watchOnboardingJob(async () => { controller.abort(); return { status: 'completed' } }, () => assert.fail('Late response'), controller.signal), 'cancelled')
    let reads = 0
    assert.equal(await watchOnboardingJob(async () => { reads++; return { status: 'running' } }, () => {}, new AbortController().signal, async () => {}), 'paused')
    assert.equal(reads, 120)
})

test('PDF validation rejects wrong extensions, empty and oversized files', () => {
    const { validatePdf } = fixture().load('lib/onboarding.ts')
    assert.equal(validatePdf({ name: 'REPORT.PDF', size: 100 }), null)
    for (const file of [{ name: 'a.txt', size: 10 }, { name: 'a.pdf', size: 0 }, { name: 'a.pdf', size: 25 * 1024 * 1024 + 1 }]) assert.ok(validatePdf(file))
})
