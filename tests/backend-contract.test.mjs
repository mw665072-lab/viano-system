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

// The real TypeScript modules with a fake transport and in-memory storage; no backend.
function fixture(responses = [], { userId = 'user-a' } = {}) {
    const calls = [], cache = new Map(), session = new Map()
    const local = new Map([['authToken', 'test-jwt'], ...(userId ? [['userId', userId]] : [])])
    const store = map => ({ getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) })
    const context = vm.createContext({
        console, setTimeout, clearTimeout, Date,
        process: { env: { NEXT_PUBLIC_API_URL: 'https://backend.invalid' } },
        localStorage: store(local), sessionStorage: store(session),
        window: { dispatchEvent() {} }, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o?.detail } },
        fetch: async (url, options) => {
            calls.push({ url, ...options })
            if (!responses.length) throw new Error('Unexpected network request')
            const { status = 200, body, headers = {} } = responses.shift()
            const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
            return { ok: status >= 200 && status < 300, status, json: async () => body, headers: { get: name => lower[name.toLowerCase()] ?? null } }
        },
    })
    function load(file) {
        if (cache.has(file)) return cache.get(file)
        const loaded = { exports: {} }
        cache.set(file, loaded.exports)
        const code = ts.transpileModule(readFileSync(resolve(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
        const resolveDependency = dep => dep.startsWith('@/') ? dep.slice(2) + '.ts' : `${dirname(file)}/${dep.replace(/^\.\//, '')}.ts`
        new vm.Script(`(function(module, exports, require) {${code}\n})`, { filename: file }).runInContext(context)(loaded, loaded.exports, dep => load(resolveDependency(dep)))
        return loaded.exports
    }
    return { load, calls, session }
}

const pending = (extra = {}) => ({ status: 409, body: { detail: { code: 'verification_pending', message: 'Checking permits', ...extra } } })

test('409 verification_pending carries the server wait from the body, then the Retry-After header', async () => {
    const f = fixture([pending({ retry_after_seconds: 4 }), { ...pending(), headers: { 'Retry-After': '3' } }, pending()])
    const { outreachAPI, getOutreachErrorCode } = f.load('lib/api.ts')
    const { permitRetrySeconds, DEFAULT_PERMIT_RETRY_SECONDS } = f.load('lib/permit-check.ts')
    const errors = []
    for (let i = 0; i < 3; i++) await outreachAPI.prepare('item/1').catch(err => errors.push(err))
    assert.equal(f.calls[0].method, 'POST')
    assert.match(f.calls[0].url, /\/api\/outreach\/items\/item%2F1\/prepare$/)
    assert.deepEqual(errors.map(getOutreachErrorCode), ['verification_pending', 'verification_pending', 'verification_pending'])
    assert.deepEqual(errors.map(e => e.retryAfterSeconds), [4, 3, null])
    assert.deepEqual(errors.map(permitRetrySeconds), [4, 3, DEFAULT_PERMIT_RETRY_SECONDS])
})

test('permit retry waits are rounded up and bounded', () => {
    const f = fixture()
    const { ApiError } = f.load('lib/api.ts')
    const { permitRetrySeconds } = f.load('lib/permit-check.ts')
    const err = seconds => Object.assign(new ApiError('x', 409, {}), { retryAfterSeconds: seconds })
    assert.equal(permitRetrySeconds(err(0)), 1)
    assert.equal(permitRetrySeconds(err(2.2)), 3)
    assert.equal(permitRetrySeconds(err(86_400)), 300)
    assert.equal(permitRetrySeconds(new Error('offline')), 5)
})

test('the live check status wins; the draft and the home summary are fallbacks; unknown values show nothing', () => {
    const { permitCheckStatus, PERMIT_CHECK_COPY, PERMIT_CHECK_STATUSES } = fixture().load('lib/permit-check.ts')
    assert.equal(permitCheckStatus({ verification: { check_status: 'pending' }, draft: { permit_check: 'unavailable' } }), 'pending')
    assert.equal(permitCheckStatus({ verification: { check_status: null }, draft: { permit_check: 'unavailable' } }), 'unavailable')
    assert.equal(permitCheckStatus({ permit_check: { status: 'awaiting_review', label: 'On hold' } }), 'awaiting_review')
    assert.equal(permitCheckStatus({ permit_check: { status: null } }), null)
    assert.equal(permitCheckStatus({ verification: { check_status: 'internal_state' } }), null)
    assert.equal(permitCheckStatus(null), null)
    for (const status of PERMIT_CHECK_STATUSES) assert.ok(PERMIT_CHECK_COPY[status].label && PERMIT_CHECK_COPY[status].description)
})

test('the messages-paused banner shows only while messages are paused, worded from paused_reason', () => {
    const { messagesPausedNotice } = fixture().load('lib/property-quota.ts')
    const status = extra => ({ suspended_message_count: 0, paused_count: 0, paused_reason: null, ...extra })
    assert.equal(messagesPausedNotice(status()), null)
    assert.equal(messagesPausedNotice(status({ paused_reason: 'payment_failed', paused_count: 0 })), null)
    assert.equal(messagesPausedNotice(null), null)

    const failed = messagesPausedNotice(status({ paused_reason: 'payment_failed', paused_count: 3, suspended_message_count: 3 }))
    assert.equal(failed.action, 'update_payment')
    assert.match(failed.title, /payment failed/)
    assert.match(failed.message, /^3 scheduled messages are paused because your last payment failed/)

    const ended = messagesPausedNotice(status({ paused_reason: 'subscription_canceled', paused_count: 1 }))
    assert.equal(ended.action, 'subscribe')
    assert.match(ended.message, /^1 scheduled message is paused because your subscription ended/)

    assert.match(messagesPausedNotice(status({ paused_reason: 'cancel_scheduled', paused_count: 2 })).message, /cancellation date/)
    // An older backend: no paused_* fields, only suspended_message_count.
    assert.equal(messagesPausedNotice({ suspended_message_count: 2 }).title, 'Messages paused')
})

test('a quota billing_lock blocks adding properties with its reason and billing button', () => {
    const { billingLockBlocker, getUploadBlocker } = fixture().load('lib/property-quota.ts')
    const lock = code => ({ feature: 'add_property', code, requires_upgrade: false, billing_action: 'manage_billing' })
    assert.deepEqual({ ...billingLockBlocker(lock('payment_required')) }, { action: 'update_payment', message: 'Your last payment failed. Update your payment method to add properties.' })
    assert.match(billingLockBlocker(lock('billing_state_unknown')).message, /Review your billing details/)
    assert.equal(billingLockBlocker({ code: 'free_tier', billing_action: 'upgrade' }).action, 'upgrade')
    assert.equal(getUploadBlocker({ remaining: 5, upload_slots: 5, billing_lock: lock('payment_required') }, null).action, 'update_payment')
})

test('brokerage lookup: membership null is an answer, cached for the session; a 404 is an error', async () => {
    const f = fixture([{ body: { membership: null } }])
    const { getBrokerContext } = f.load('lib/brokerages.ts')
    assert.equal(await getBrokerContext(), null)
    assert.equal(await getBrokerContext(), null)
    assert.equal(f.calls.length, 1)
    assert.match(f.calls[0].url, /\/api\/brokerages\/me$/)
    assert.equal(JSON.parse(f.session.get('viano:broker-context')).membership, null)

    const g = fixture([{ status: 404, body: { detail: 'Not Found' } }])
    await assert.rejects(g.load('lib/brokerages.ts').getBrokerContext(), err => err.status === 404)
})
