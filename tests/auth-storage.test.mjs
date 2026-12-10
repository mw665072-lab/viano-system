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

const CAPABILITIES = 'viano:capabilities'
const BROKER_CONTEXT = 'viano:broker-context'

function storage(entries = {}) {
    const map = new Map(Object.entries(entries))
    return {
        map,
        getItem: key => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => { map.set(key, String(value)) },
        removeItem: key => { map.delete(key) },
    }
}

// The real lib/api.ts with in-memory storage. It must load on its own: no runtime imports.
function loadApi(local, session) {
    const context = vm.createContext({
        console, setTimeout, clearTimeout, Date,
        process: { env: { NEXT_PUBLIC_API_URL: 'https://backend.invalid' } },
        localStorage: local, sessionStorage: session,
        window: { dispatchEvent() {} }, CustomEvent: class {},
    })
    const source = readFileSync(resolve(root, 'lib/api.ts'), 'utf8')
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const loaded = { exports: {} }
    new vm.Script(`(function(module, exports, require) {${code}\n})`, { filename: 'lib/api.ts' }).runInContext(context)(
        loaded, loaded.exports, dependency => { throw new Error(`lib/api.ts imported ${dependency} at runtime`) },
    )
    return loaded.exports
}

const savedAccess = userId => JSON.stringify({ userId, at: 1, capabilities: { property_valuation: { allowed: true } }, fundingSource: 'individual', brokerageName: '' })
const login = userId => ({ user_id: userId, email: `${userId}@example.test`, first_name: 'Test', last_name: 'User', access_token: 'jwt' })

test('sign-out forgets saved access, the brokerage lookup and registered caches', () => {
    const local = storage({ userId: 'user-a', authToken: 'jwt', [CAPABILITIES]: savedAccess('user-a') })
    const session = storage({ [BROKER_CONTEXT]: JSON.stringify({ userId: 'user-a', at: 1, membership: null }) })
    const api = loadApi(local, session)
    let cleared = 0
    api.onAuthCleared(() => { cleared += 1 })

    api.clearAuth()

    assert.equal(local.getItem(CAPABILITIES), null)
    assert.equal(session.getItem(BROKER_CONTEXT), null)
    assert.equal(local.getItem('userId'), null)
    assert.equal(cleared, 1)
})

test('signing in as a different user forgets the previous user\'s saved access', () => {
    const local = storage({ userId: 'user-a', [CAPABILITIES]: savedAccess('user-a') })
    const session = storage({ [BROKER_CONTEXT]: JSON.stringify({ userId: 'user-a', at: 1, membership: null }) })
    const api = loadApi(local, session)

    api.saveAuth(login('user-b'))

    assert.equal(local.getItem(CAPABILITIES), null)
    assert.equal(session.getItem(BROKER_CONTEXT), null)
    assert.equal(local.getItem('userId'), 'user-b')
})

test('signing in again as the same user keeps the saved access', () => {
    const local = storage({ userId: 'user-a', [CAPABILITIES]: savedAccess('user-a') })
    const session = storage()
    const api = loadApi(local, session)

    api.saveAuth(login('user-a'))

    assert.equal(local.getItem(CAPABILITIES), savedAccess('user-a'))
})
