import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Run the real TypeScript modules with isolated transport/storage; no backend or paid providers.
function fixture(responses = []) {
    const calls = [], events = [], cache = new Map()
    const context = vm.createContext({
        console, AbortController, setTimeout, clearTimeout, Date,
        process: { env: { NEXT_PUBLIC_API_URL: 'https://backend.invalid' } },
        localStorage: { getItem: key => key === 'authToken' ? 'test-jwt' : null },
        sessionStorage: { getItem: () => null },
        window: { dispatchEvent: event => events.push(event) },
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail } },
        fetch: async (url, options) => {
            calls.push({ url, ...options })
            if (!responses.length) throw new Error('Unexpected network request')
            const { status = 200, body } = responses.shift()
            return { ok: status >= 200 && status < 300, status, json: async () => body }
        },
    })
    function load(name) {
        if (cache.has(name)) return cache.get(name)
        const loaded = { exports: {} }
        cache.set(name, loaded.exports)
        const source = readFileSync(resolve(root, name), 'utf8')
        const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
        const run = new vm.Script(`(function(module, exports, require) {${code}\n})`, { filename: name }).runInContext(context)
        run(loaded, loaded.exports, dependency => load(dependency.replace('@/', '') + '.ts'))
        return loaded.exports
    }
    return { load, calls, events }
}
const request = (state, extra = {}) => ({ request_id: 'request-1', state, reason: null, ...extra })

test('verification endpoints send authenticated POST commands and GET status/polls', async () => {
    const f = fixture([{ status: 202, body: request('pending') }, { body: {} }, { body: request('completed') }])
    const { verificationAPI } = f.load('lib/api.ts')
    await verificationAPI.refresh('property/id', 'insurance_review')
    await verificationAPI.getStatus('property/id')
    await verificationAPI.getRequest('request/id')
    assert.match(f.calls[0].url, /property%2Fid\/verification-refresh$/)
    assert.equal(f.calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(f.calls[0].body), { reason: 'insurance_review' })
    assert.match(f.calls[1].url, /property%2Fid\/verification-status$/)
    assert.match(f.calls[2].url, /verification-requests\/request%2Fid$/)
    for (const call of f.calls) assert.equal(call.headers.Authorization, 'Bearer test-jwt')
    for (const call of f.calls.slice(1)) assert.ok(!call.method || call.method === 'GET')
})

test('passive free open accepts a 200 skipped response without retrying', async () => {
    const f = fixture([{ body: request('skipped', { request_id: null, reason: 'free_tier' }) }])
    const api = f.load('lib/api.ts').verificationAPI
    const result = await api.refresh('p', 'open_property')
    assert.equal(result.state, 'skipped')
    assert.equal(f.calls.length, 1)
})

test('structured 402 preserves payment remediation and invalidates cached access', async () => {
    const lock = { feature: 'permit_verification', code: 'billing_state_unknown', billing_action: 'manage_billing', requires_upgrade: false }
    const f = fixture([{ status: 402, body: { detail: lock } }])
    const { verificationAPI, ApiError } = f.load('lib/api.ts')
    await assert.rejects(verificationAPI.refresh('p', 'manual_refresh'), error => error instanceof ApiError && error.status === 402 && error.detail === lock && /billing details/.test(error.message))
    assert.equal(f.events.length, 1)
    assert.equal(f.events[0].type, 'viano:billing-denied')
    assert.equal(f.events[0].detail.billing_action, 'manage_billing')
})

test('process message reads include JWT for the newly protected endpoint', async () => {
    const f = fixture([{ body: [] }])
    await f.load('lib/api.ts').processAPI.getMessages('process-1')
    assert.match(f.calls[0].url, /\/api\/process\/messages\/process-1$/)
    assert.equal(f.calls[0].headers.Authorization, 'Bearer test-jwt')
})

test('polls queued/running requests with GET until completion', async () => {
    const { watchVerification } = fixture().load('lib/verification-flow.ts')
    const updates = [], delays = [], reads = []
    const queue = [request('running'), request('completed', { cache_reused: true })]
    await watchVerification(Promise.resolve(request('pending')), async id => { reads.push(id); return queue.shift() }, value => updates.push(value.state), new AbortController().signal, async delay => { delays.push(delay) })
    assert.deepEqual(updates, ['pending', 'running', 'completed'])
    assert.deepEqual(reads, ['request-1', 'request-1'])
    assert.deepEqual(delays, [3000, 3000])
})

test('StrictMode subscribers can share one command and ignore the abandoned subscriber', async () => {
    const { watchVerification } = fixture().load('lib/verification-flow.ts')
    let commands = 0
    const initial = Promise.resolve().then(() => { commands++; return request('completed') })
    const first = new AbortController(), second = new AbortController()
    first.abort()
    const abandoned = [], current = []
    const read = async () => { throw new Error('Terminal requests must not poll') }
    await Promise.all([
        watchVerification(initial, read, r => abandoned.push(r), first.signal),
        watchVerification(initial, read, r => current.push(r), second.signal),
    ])
    assert.equal(commands, 1)
    assert.equal(abandoned.length, 0)
    assert.equal(current.length, 1)
})

test('switching properties ignores an in-flight poll result', async () => {
    const { watchVerification } = fixture().load('lib/verification-flow.ts')
    const controller = new AbortController(), states = []
    await watchVerification(Promise.resolve(request('running')), async () => {
        controller.abort()
        return request('completed')
    }, r => states.push(r.state), controller.signal, async () => {})
    assert.deepEqual(states, ['running'])
})

test('terminal states and missing request IDs do not poll', () => {
    const { verificationPollDelay } = fixture().load('lib/verification-flow.ts')
    for (const state of ['completed', 'skipped', 'failed', 'unknown']) assert.equal(verificationPollDelay(request(state), 0), null)
    assert.equal(verificationPollDelay(request('pending', { request_id: null }), 0), null)
})

test('retry boundary is respected and long scheduled retries stop browser polling', () => {
    const { verificationPollDelay } = fixture().load('lib/verification-flow.ts')
    const now = Date.now()
    assert.equal(verificationPollDelay(request('pending', { next_retry_at: new Date(now + 30_000).toISOString() }), 0, now), 30_000)
    assert.equal(verificationPollDelay(request('pending', { next_retry_at: new Date(now + 86_400_000).toISOString() }), 0, now), null)
    assert.equal(verificationPollDelay(request('pending', { next_retry_at: 'invalid' }), 0, now), 3000)
})

test('polling has a finite request budget and propagates network errors', async () => {
    const { watchVerification } = fixture().load('lib/verification-flow.ts')
    let reads = 0
    await watchVerification(Promise.resolve(request('running')), async () => { reads++; return request('running') }, () => {}, new AbortController().signal, async () => {})
    assert.equal(reads, 120)
    await assert.rejects(watchVerification(Promise.resolve(request('pending')), async () => { throw new Error('offline') }, () => {}, new AbortController().signal, async () => {}), /offline/)
})

test('free/expired locks upgrade; failed/unknown billing uses manage billing', () => {
    const { capabilityAction } = fixture().load('lib/verification-flow.ts')
    for (const reason of ['free_tier', 'subscription_expired']) assert.equal(capabilityAction({ reason, billing_action: 'upgrade' }), 'upgrade')
    for (const reason of ['payment_required', 'billing_state_unknown']) assert.equal(capabilityAction({ reason, billing_action: 'manage_billing' }), 'update_payment')
    assert.equal(capabilityAction(null), 'update_payment')
})

test('billing lock wins over positive upload slots; free inspection slots remain available', () => {
    const { getUploadBlocker } = fixture().load('lib/property-quota.ts')
    const quota = { remaining: 2, upload_slots: 2, pending_drafts: 0 }
    assert.equal(getUploadBlocker(quota, null), null)
    assert.equal(getUploadBlocker({ ...quota, billing_lock: { billing_action: 'manage_billing' } }, null).action, 'update_payment')
    assert.equal(getUploadBlocker({ ...quota, upload_slots: 0, pending_drafts: 2 }, null).action, 'review_drafts')
})

test('legacy requires_subscription cannot override current billing remediation', async () => {
    const f = fixture([{ body: { capabilities: { permit_verification: { allowed: false, billing_action: 'manage_billing' } } } }])
    assert.equal(await f.load('lib/property-quota.ts').resolvePlanLimitAction(true), 'update_payment')
})

test('cached completion and disabled rollout have human-readable copy', () => {
    const { verificationMessage } = fixture().load('lib/verification-flow.ts')
    assert.match(verificationMessage(request('completed', { cache_reused: true })), /saved permit evidence/)
    assert.match(verificationMessage(request('skipped', { reason: 'feature_off' })), /not enabled/)
    assert.doesNotMatch(verificationMessage(request('skipped', { reason: 'internal:secret:reason' })), /secret/)
})
