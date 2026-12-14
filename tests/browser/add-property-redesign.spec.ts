import { test, expect, type Page } from '@playwright/test'
import type { DraftReview, OnboardingJob } from '../../lib/onboarding'

const path = '/manage-properties/add-properties'
const identity = { client_name: 'Test Homeowner', address: '1 Main St', city: 'Tampa', state: 'FL', zip_code: '33602', inspection_date: null, last_sale_price: 250000, last_sale_date: '2020-01-01' }
const draft = (id = 'property-exact'): DraftReview => ({
    property_id: id, revision: 1, is_draft: true, identity: { ...identity }, reviewed_systems: [], improvements: [],
    credits: { status: 'unanswered', types: [] }, interests: [], documents: [], jobs: [], validation_errors: [], warnings: [],
    legacy_wins_needing_review: null, process_id: null, interest_counts: {}, saved_interest_count: 0, needs_review_count: 0,
    dated_improvement_count: 0, system_preview: [],
})
const job = (id: string, status: OnboardingJob['status'], propertyId = 'property-exact'): OnboardingJob => ({
    job_id: id, property_id: propertyId, document_id: 'document-1', kind: 'extraction', status, progress: 0, attempts: 1,
    error: status === 'failed' ? 'Could not read this report' : null, retryable: status === 'failed', result: { original_filename: 'report.pdf' },
})
const node = { category_id: 'sports', node_id: 'sports.team', parent_id: 'sports', label: 'Test Team', kind: 'entity', matchable: true }
type Command = { pathname: string; method: string; body: Record<string, unknown> }

async function setup(page: Page, initial = draft(), theme = 'light', used = 3, broker = false) {
    const state = {
        review: initial, commands: [] as Command[], reads: [] as string[], unexpected: [] as string[],
        stale: false, deny: '' as '' | 'quota' | 'ownership', legacy: false, uploads: 0,
        completeJobs: true, confirmReadsFail: false,
    }
    await page.addInitScript(theme => {
        localStorage.setItem('theme', theme)
        localStorage.setItem('userId', 'onboarding-test-user')
        localStorage.setItem('authToken', 'fake-test-token')
        localStorage.setItem('userName', 'Test Agent')
    }, theme)
    await page.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url()), pathname = url.pathname, method = request.method()
        if (!pathname.startsWith('/api/')) {
            if (url.origin === new URL(test.info().project.use.baseURL!).origin) return route.continue()
            return route.abort() // No external services, including analytics, during these tests.
        }
        const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
        expect(request.headers().authorization).toBe('Bearer fake-test-token')
        const body = request.headers()['content-type']?.includes('application/json') && request.postData() ? request.postDataJSON() as Record<string, unknown> : {}
        if (method === 'GET') state.reads.push(pathname)
        else state.commands.push({ pathname, method, body })
        const apply = () => {
            for (const [key, value] of Object.entries(body)) {
                if (key in state.review.identity) Object.assign(state.review.identity, { [key]: value })
                if (['reviewed_systems', 'improvements', 'credits', 'interests'].includes(key)) Object.assign(state.review, { [key]: value })
            }
            state.review.revision++
        }
        if (pathname === '/api/brokerages/me') return send({ membership: null })
        if (pathname === '/api/auth/user/me') return send({ id: 'onboarding-test-user', first_name: 'Test', last_name: 'Agent', sms_consent: false })
        if (pathname === '/api/billing/status') return send({ funding_source: broker ? 'brokerage' : 'individual', plan: broker ? 'brokerage' : 'core', plan_name: 'Core', total_properties: used, property_limit: 10, has_subscription: true, capabilities: { permit_verification: { allowed: true }, property_valuation: { allowed: true }, sale_enrichment: { allowed: true } } })
        if (pathname === '/api/property/bulk-upload/quota') return send({ current_count: used, max_allowed: 10, remaining: 10 - used, upload_slots: 10 - used, pending_drafts: 0 })
        if (pathname === '/api/interests/taxonomy') return send({ catalog_version: 'test', categories: [{ category_id: 'sports', label: 'Sports' }], nodes: [{ ...node, node_id: 'sports', label: 'Sports', kind: 'category', matchable: false }, node] })
        if (pathname === '/api/interests/search') return send({ catalog_version: 'test', total: 1, items: [node] })
        if (pathname === '/api/property/drafts') return send(state.review, 201)
        if (pathname.endsWith('/review')) {
            if (state.legacy) return send({ detail: 'Enable the new flow with POST /my-properties/id/onboarding' }, 409)
            if (!state.review.is_draft && state.confirmReadsFail) return send({ detail: 'Temporarily unavailable' }, 503)
            return send(state.review)
        }
        if (pathname.endsWith('/onboarding')) { state.legacy = false; return send(state.review) }
        if (pathname.endsWith('/draft') || pathname.endsWith('/interests')) {
            if (state.stale) {
                state.stale = false; state.review.revision++; state.review.identity.city = 'Miami'
                return send({ detail: { code: 'stale_revision', current_revision: state.review.revision } }, 409)
            }
            expect(body.expected_revision).toBe(state.review.revision)
            apply(); return send(state.review)
        }
        if (pathname.endsWith('/confirm')) {
            expect(body.expected_revision).toBe(state.review.revision)
            apply()
            if (state.deny === 'quota') { state.deny = ''; return send({ detail: { message: 'Plan limit reached', revision: state.review.revision } }, 402) }
            if (state.deny === 'ownership' && !body.confirm_conflict) return send({ detail: { conflict: true, can_override: true, requires_confirmation: true, message: 'A newer inspection can transfer this property.', revision: state.review.revision } }, 409)
            state.review.is_draft = false; state.review.process_id = 'process-1'
            state.review.jobs.push({ ...job('process-job', 'completed'), kind: 'processing', document_id: null })
            return send({ success: true, property_id: state.review.property_id, process_id: 'process-1', job_id: 'process-job', revision: state.review.revision, status: 'pending' })
        }
        if (pathname === '/api/property/upload-and-extract') {
            state.uploads++
            const id = url.searchParams.get('property_id') ?? `uploaded-${state.uploads}`
            state.review.property_id = id
            state.review.documents.push({ document_id: 'document-1', filename: 'report.pdf', doc_type: 'home_inspection', storage_status: 'uploaded' })
            state.review.jobs.push(job(`job-${state.uploads}`, 'pending', id))
            return send({ success: true, property_id: id, upload_id: 'upload-id', job_id: `job-${state.uploads}`, status: 'pending' }, 202)
        }
        if (pathname.endsWith('/retry')) {
            state.review.jobs[0].status = 'retried'
            const replacement = job('replacement-job', 'pending', state.review.property_id)
            state.review.jobs.push(replacement); return send(replacement, 202)
        }
        if (pathname.includes('/extraction-jobs/')) {
            const current = state.review.jobs.find(j => j.job_id === pathname.split('/').pop())!
            expect(current).toBeDefined()
            if (state.completeJobs && current.status === 'pending') {
                current.status = 'completed'; current.progress = 100
                current.result.identity = { client_name: 'Extracted Homeowner' }
                current.result.system_suggestions = [{ system_key: 'document-1:0', system_type: 'hvac', name: 'Upstairs', brand: '', age_at_inspection: null, source_document_id: 'document-1' }]
            }
            return send(current)
        }
        state.unexpected.push(`${method} ${pathname}`)
        return send({ detail: 'Unexpected mock endpoint' }, 501)
    })
    return state
}


const pdf = { name: 'Home-inspection-report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }
async function ready(page: Page, query = '') {
    await page.goto(path + query)
    await expect(page.getByRole('radio', { name: /Upload inspection PDF/ })).toBeVisible()
    await expect(page.getByText('Checking property usage…')).toHaveCount(0)
    await page.addStyleTag({ content: 'nextjs-portal { display:none!important }' })
}
for (const theme of ['light', 'dark']) for (const width of [1440, 390]) for (const state of ['default', 'attached', width === 1440 ? 'full' : 'first-home']) {
    test(`screenshots ${width} ${state} ${theme}`, async ({ page }) => {
        await page.setViewportSize({ width, height: state === 'full' ? 1200 : 1000 })
        await setup(page, draft(), theme, state === 'full' ? 10 : state === 'first-home' ? 0 : 3)
        await ready(page, state === 'first-home' ? '?welcome=1' : '')
        if (state === 'attached') await page.getByLabel('PDF reports').setInputFiles(pdf)
        if (state === 'full') { await expect(page.getByText("You've used all 10 properties on Core. Upgrade to add more.")).toBeVisible(); await expect(page.getByRole('radio').first()).toBeDisabled() }
        if (state === 'first-home') { await expect(page.getByRole('heading', { name: 'Add your first home' })).toBeVisible(); await expect(page.getByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', '/dashboard') }
        await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        await page.screenshot({ path: `.preview/add-property-${width}-${state}-${theme}.png`, fullPage: true })
    })
}
test('keyboard choices, browser Back, validation, remove and upload preserve endpoint and report type', async ({ page }) => {
    const state = await setup(page)
    await ready(page)
    const methods = page.getByRole('radiogroup', { name: 'How do you want to add this property?' })
    await methods.getByRole('radio').first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(/method=bulk&type=home/)
    await page.goBack()
    await expect(methods.getByRole('radio').first()).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: '4-Point Inspection', exact: true }).click()
    await page.getByLabel('PDF reports').setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('bad') })
    await expect(page.getByText('Choose a PDF document.')).toBeVisible()
    await expect(page.getByRole('button', { name: /Extract details/ })).toBeDisabled()
    await page.getByLabel('PDF reports').setInputFiles(pdf)
    await page.getByRole('button', { name: 'Remove selected PDF' }).click()
    await expect(page.getByRole('button', { name: /Extract details/ })).toBeDisabled()
    await page.getByLabel('PDF reports').setInputFiles(pdf)
    const request = page.waitForRequest(r => r.url().includes('/upload-and-extract'))
    await page.getByRole('button', { name: 'Extract details', exact: true }).click()
    expect((await request).url()).toContain('doc_type=4point')
    await expect(page).toHaveURL(/draft=uploaded-1/)
    await expect(page.locator('[aria-current=step]')).toContainText('Review details')
    expect(state.uploads).toBe(1)
})
test('brokerage full has no upgrade, zero properties without signup does not show welcome', async ({ page }) => {
    await setup(page, draft(), 'light', 10, true)
    await ready(page)
    await expect(page.getByText('Your brokerage property allocation is full. Ask your broker for a larger allocation.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upgrade plan' })).toHaveCount(0)
})
test('manual draft and activation keep original commands', async ({ page }) => {
    const state = await setup(page)
    await ready(page, '?method=manual&type=home')
    await page.getByRole('button', { name: 'Start a manual draft', exact: true }).click()
    await expect(page.getByLabel('Homeowner name')).toBeVisible()
    await page.getByRole('button', { name: 'Confirm Property', exact: true }).click()
    await expect(page.locator('[aria-current=step]')).toContainText('Activate on Viano')
    expect(state.commands.filter(c => c.pathname.endsWith('/confirm'))).toHaveLength(1)
    expect(state.commands.some(c => c.pathname === '/api/property/drafts')).toBe(true)
})
test('upload error offers retry and manual without losing file', async ({ page }) => {
    await setup(page)
    await page.route('**/api/property/upload-and-extract*', r => r.fulfill({ status: 422, json: { detail: 'This PDF is password-protected. Remove the password and try again.' } }))
    await ready(page)
    await page.getByLabel('PDF reports').setInputFiles(pdf)
    await page.getByRole('button', { name: 'Extract details', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: "We couldn't read" })).toBeVisible()
    await expect(page.getByText('This PDF is password-protected. Remove the password and try again.')).toBeVisible()
    await page.getByRole('button', { name: 'Enter manually', exact: true }).click()
    await expect(page).toHaveURL(/method=manual/)
})

test('bulk retains selection, per-file report types and individual review links', async ({ page }) => {
    const state = await setup(page)
    await ready(page, '?method=bulk&type=home')
    await page.getByLabel('PDF reports').setInputFiles([pdf, { ...pdf, name: 'Four-point.pdf' }])
    await page.getByRole('checkbox', { name: 'Select Home-inspection-report.pdf', exact: true }).uncheck()
    await page.getByRole('combobox', { name: 'Report type for Four-point.pdf' }).selectOption('4point')
    const request = page.waitForRequest(r => r.url().includes('/upload-and-extract'))
    await page.locator('.onboarding-footer').getByRole('button', { name: 'Confirm selected (1)', exact: true }).click()
    expect((await request).url()).toContain('doc_type=4point')
    await expect(page.getByRole('link', { name: 'Review property', exact: true })).toHaveAttribute('href', /draft=uploaded-1/)
    await expect(page.getByRole('checkbox', { name: 'Select Home-inspection-report.pdf', exact: true })).toBeVisible()
    expect(state.uploads).toBe(1)
})
test('tablet uses desktop shell and pending drafts remain distinct from plan full', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await setup(page, draft(), 'light', 0)
    await page.route('**/api/property/bulk-upload/quota', r => r.fulfill({ json: { current_count: 0, max_allowed: 10, remaining: 10, upload_slots: 0, pending_drafts: 10 } }))
    await ready(page)
    await expect(page.getByRole('heading', { name: 'Add your first home' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Add Property', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Review drafts', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upgrade plan', exact: true })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('mobile failed extraction recovers within the same saved draft', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const initial = draft(); initial.jobs = [job('failed-job', 'failed')]
    const state = await setup(page, initial); state.completeJobs = false
    await page.goto(path + '?draft=property-exact&method=pdf&type=home')
    const recovery = page.getByRole('alert').filter({ hasText: "We couldn't read this report" })
    await expect(recovery).toBeVisible()
    await recovery.getByRole('button', { name: 'Enter manually' }).click()
    await expect(page).toHaveURL(/draft=property-exact&method=manual/)
    await expect(page.getByLabel('Homeowner name')).toBeFocused()
    await recovery.getByRole('button', { name: 'Try again' }).click()
    await expect(recovery).toHaveCount(0)
    expect(state.commands.some(c => c.pathname.endsWith('/failed-job/retry'))).toBe(true)
    expect(state.commands.some(c => c.pathname === '/api/property/drafts')).toBe(false)
    const box = await page.locator('.onboarding-editor-footer').boundingBox()
    expect(box!.y + box!.height).toBeLessThanOrEqual(844)
})
