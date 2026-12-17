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

// The real lib/page-meta.ts: server layouts and the client header both import it, so it has no runtime imports.
function loadPageMeta() {
    const source = readFileSync(resolve(root, 'lib/page-meta.ts'), 'utf8')
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
    const loaded = { exports: {} }
    new vm.Script(`(function(module, exports, require) {${code}\n})`, { filename: 'lib/page-meta.ts' }).runInContext(vm.createContext({}))(
        loaded, loaded.exports, dependency => { throw new Error(`lib/page-meta.ts imported ${dependency} at runtime`) },
    )
    return loaded.exports
}

const meta = loadPageMeta()
const query = entries => ({ get: name => entries[name] ?? null })
// Arrays from the vm context have another realm's prototype: copy them before deepEqual.
const crumbs = path => Array.from(meta.pageMetaFor(path).breadcrumb ?? [], ({ label, href }) => `${label} ${href}`)

const TABLE = [
    ['/dashboard', [], 'Welcome Back, Talha!'],
    ['/messages', [], 'Messages'],
    ['/manage-properties', [], 'Manage Properties'],
    ['/shield', [], 'Shield'],
    ['/contractors', [], 'Contractors'],
    ['/profile', [], 'Profile'],
    ['/requiring-action', ['Dashboard /dashboard'], 'Properties Requiring Attention'],
    ['/top-appreciating-properties', ['Dashboard /dashboard'], 'Top Appreciating Properties'],
    ['/recent-alerts', ['Dashboard /dashboard'], 'Property Alerts'],
    ['/manage-properties/add-properties', ['Manage Properties /manage-properties'], 'Add Property'],
    ['/no-such-page', [], 'Page not found'],
]

test('every route in the design table gets its title and breadcrumb', () => {
    for (const [path, breadcrumb, title] of TABLE) {
        assert.equal(meta.headerTitle(meta.pageMetaFor(path), 'Talha'), title, path)
        assert.deepEqual(crumbs(path), breadcrumb, path)
    }
    assert.equal(meta.headerTitle(meta.pageMetaFor('/dashboard'), null), 'Welcome Back!')
})

test('Add New Property is hidden only on the add-property page', () => {
    const hidden = [...TABLE.map(([path]) => path), '/upcoming-touchpoints', '/messages/contacted', '/broker/agents', '/billing/success']
        .filter(path => meta.pageMetaFor(path).hideAddProperty)
    assert.deepEqual(hidden, ['/manage-properties/add-properties'])
})

test('sub-pages and sections resolve to their page', () => {
    assert.deepEqual(crumbs('/upcoming-touchpoints'), ['Dashboard /dashboard'])
    assert.deepEqual(crumbs('/messages/contacted'), ['Messages /messages'])
    assert.deepEqual(crumbs('/messages/celebrations'), ['Messages /messages'])
    assert.equal(meta.pageMetaFor('/messages/property/42').title, 'Messages')
    assert.equal(meta.pageMetaFor('/broker/properties/7').title, 'Brokerage')
    assert.equal(meta.pageMetaFor('/billing/cancel').title, 'Plans & billing')
    assert.equal(meta.pageMetaFor('/recent-alerts/').title, 'Property Alerts')
    assert.equal(meta.pageMetaFor('/messages/unknown').title, 'Page not found')
})

test('a saved draft is the review step and returns to the drafts list', () => {
    const draft = meta.pageMetaFor('/manage-properties/add-properties', query({ draft: 'abc' }))
    assert.equal(draft.title, 'Review Property')
    assert.equal(draft.hideAddProperty, true)
    assert.deepEqual(Array.from(draft.breadcrumb, crumb => crumb.href), ['/manage-properties?status=Draft'])
    assert.equal(meta.pageMetaFor('/manage-properties/add-properties', query({})).title, 'Add Property')
})

test('document titles are "{Page} · Viano" and keep the template for nested pages', () => {
    assert.equal(meta.documentTitleFor('/manage-properties/add-properties'), 'Add Property · Viano')
    assert.equal(meta.documentTitleFor('/dashboard'), 'Dashboard · Viano')
    assert.equal(meta.documentTitleFor('/recent-alerts'), 'Property Alerts · Viano')
    assert.deepEqual(JSON.parse(JSON.stringify(meta.pageMetadata('/manage-properties'))), { title: { absolute: 'Manage Properties · Viano', template: '%s · Viano' } })
    assert.equal(meta.notFoundMetadata.title.absolute, 'Page not found · Viano')
})
