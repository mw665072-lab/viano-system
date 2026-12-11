import { test, expect, type Page } from '@playwright/test'
import type { DraftReview, DraftForm, OnboardingJob } from '../../lib/onboarding'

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

async function setup(page: Page, initial = draft()) {
    const state = {
        review: initial, commands: [] as Command[], reads: [] as string[], unexpected: [] as string[],
        stale: false, deny: '' as '' | 'quota' | 'ownership', legacy: false, uploads: 0,
        completeJobs: true, confirmReadsFail: false,
    }
    await page.addInitScript(() => {
        localStorage.setItem('userId', 'onboarding-test-user')
        localStorage.setItem('authToken', 'fake-test-token')
        localStorage.setItem('userName', 'Test Agent')
    })
    await page.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url()), pathname = url.pathname, method = request.method()
        if (!pathname.startsWith('/api/')) {
            if (url.origin === 'http://127.0.0.1:3100') return route.continue()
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
        if (pathname === '/api/billing/status') return send({ has_subscription: true, capabilities: { permit_verification: { allowed: true }, property_valuation: { allowed: true }, sale_enrichment: { allowed: true } } })
        if (pathname === '/api/property/bulk-upload/quota') return send({ remaining: 10, upload_slots: 10, pending_drafts: 0 })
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

test('manual draft saves, resumes, and confirms once without a separate process command', async ({ page }, testInfo) => {
    const state = await setup(page)
    await page.goto(path)
    await page.getByRole('tab', { name: 'Manual Entry' }).click()
    await page.getByRole('button', { name: 'Start a manual draft' }).click()
    await expect(page).toHaveURL(/draft=property-exact$/)
    await page.getByLabel('Homeowner name').fill('Edited Homeowner')
    await page.screenshot({ path: testInfo.outputPath('onboarding-desktop.png') })
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible()
    expect(state.commands.find(c => c.method === 'PATCH')?.body).toEqual({ expected_revision: 1, client_name: 'Edited Homeowner' })
    await page.reload()
    await expect(page.getByLabel('Homeowner name')).toHaveValue('Edited Homeowner')
    await page.getByRole('button', { name: 'Confirm Property', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Property confirmed', exact: true })).toBeVisible()
    expect(state.commands.filter(c => c.pathname.endsWith('/confirm'))).toHaveLength(1)
    expect(state.commands.some(c => c.pathname.startsWith('/api/process/'))).toBe(false)
    expect(state.unexpected).toEqual([])
})

test('exact uploaded draft exposes extraction suggestions for explicit acceptance', async ({ page }) => {
    const state = await setup(page)
    await page.goto(path)
    await page.getByLabel('PDF reports').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
    await page.getByRole('button', { name: 'Extract Data' }).click()
    await expect(page).toHaveURL(/draft=uploaded-1$/)
    await page.getByRole('button', { name: 'Accept system' }).click()
    await page.getByText('Extracted property suggestions', { exact: true }).click()
    await page.getByRole('button', { name: 'Use client name' }).click()
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible()
    expect(state.review.reviewed_systems[0].system_key).toBe('document-1:0')
    expect(state.review.identity.client_name).toBe('Extracted Homeowner')
    expect(state.reads).toContain('/api/property/extraction-jobs/job-1')
    expect(state.unexpected).toEqual([])
})

test('concurrent edits retain local fields and require explicit conflict resolution', async ({ page }) => {
    const state = await setup(page); state.stale = true
    await page.goto(`${path}?draft=property-exact`)
    await page.getByLabel('Homeowner name').fill('Keep my edit')
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'This draft changed while you were editing' })).toBeVisible()
    await expect(page.getByLabel('Homeowner name')).toHaveValue('Keep my edit')
    await expect(page.getByRole('button', { name: 'Save draft', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: 'Keep my changed sections' }).click()
    await expect(page.getByLabel('City', { exact: false })).toHaveValue('Miami')
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible()
    expect(state.commands.at(-1)?.body).toEqual({ expected_revision: 2, client_name: 'Keep my edit' })
})

test('quota rejection reloads committed edits and uses the new revision on a later save', async ({ page }) => {
    const state = await setup(page); state.deny = 'quota'
    await page.goto(`${path}?draft=property-exact`)
    await page.getByLabel('Homeowner name').fill('Saved on conflict')
    await page.getByRole('button', { name: 'Confirm Property', exact: true }).click()
    await expect(page.getByText('Your reviewed edits are saved.', { exact: false })).toBeVisible()
    await page.getByLabel('Homeowner name').fill('Next edit')
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible()
    expect(state.commands.at(-1)?.body.expected_revision).toBe(2)
})

test('ownership transfer requires a separate explicit confirmation', async ({ page }) => {
    const state = await setup(page); state.deny = 'ownership'
    await page.goto(`${path}?draft=property-exact`)
    await page.getByRole('button', { name: 'Confirm Property', exact: true }).click()
    const transfer = page.getByRole('button', { name: 'Confirm newer inspection & transfer' })
    await expect(transfer).toBeVisible()
    expect(state.commands.filter(c => c.pathname.endsWith('/confirm'))).toHaveLength(1)
    await transfer.click()
    await expect(page.getByRole('heading', { name: 'Property confirmed', exact: true })).toBeVisible()
    expect(state.commands.at(-1)?.body).toEqual({ expected_revision: 2, confirm_conflict: true })
})

test('failed extraction retries with a new job ID and returns reviewable suggestions', async ({ page }) => {
    const initial = draft(); initial.jobs = [job('failed-job', 'failed')]
    const state = await setup(page, initial)
    await page.goto(`${path}?draft=property-exact`)
    await page.getByRole('button', { name: 'Retry extraction' }).click()
    await expect(page.getByRole('button', { name: 'Accept system' })).toBeVisible()
    expect(state.commands.filter(c => c.pathname.endsWith('/retry'))).toHaveLength(1)
    expect(state.reads).toContain('/api/property/extraction-jobs/replacement-job')
})

test('bulk upload keeps distinct draft IDs instead of selecting the newest draft', async ({ page }) => {
    const state = await setup(page)
    await page.goto(path)
    await page.getByRole('tab', { name: 'Bulk Upload' }).click()
    await page.getByLabel('PDF reports').setInputFiles(['one', 'two'].map(name => ({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })))
    await page.getByRole('button', { name: 'Confirm Selected (2)' }).click()
    const links = page.getByRole('link', { name: 'Review property', exact: true })
    await expect(links).toHaveCount(2)
    await expect(links.nth(0)).toHaveAttribute('href', `${path}?draft=uploaded-1`)
    await expect(links.nth(1)).toHaveAttribute('href', `${path}?draft=uploaded-2`)
    expect(state.uploads).toBe(2)
})

test('legacy migration is explicit and custom interests remain unverified inputs', async ({ page }) => {
    const state = await setup(page); state.legacy = true
    await page.goto(`${path}?draft=property-exact`)
    await expect(page.getByRole('button', { name: 'Continue with updated review' })).toBeVisible()
    expect(state.commands).toHaveLength(0)
    await page.getByRole('button', { name: 'Continue with updated review' }).click()
    await page.getByRole('button', { name: 'Test Team', exact: true }).click()
    await page.getByRole('button', { name: 'Add favorite team', exact: true }).click()
    await page.getByText('Add an interest that is not listed', { exact: true }).click()
    await page.getByLabel('Custom interest', { exact: true }).fill('  Neighborhood football  ')
    await page.getByRole('button', { name: 'Add custom interest' }).click()
    await page.getByRole('button', { name: 'Save draft', exact: true }).click()
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible()
    const interests = state.commands.at(-1)?.body.interests as DraftForm['interests']
    expect(interests).toHaveLength(2)
    expect(interests[1]).toEqual({ category_id: 'sports', custom_text: '  Neighborhood football  ', parent_id: 'sports' })
    expect(interests[0].matchable).toBeUndefined()
})

test('mobile review remains usable and guards navigation with unsaved edits', async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setup(page)
    await page.goto(`${path}?draft=property-exact`)
    await page.getByLabel('Homeowner name').fill('Unsaved edit')
    const dialog = page.waitForEvent('dialog')
    const click = page.getByRole('link', { name: 'Back to properties', exact: true }).click()
    const prompt = await dialog; expect(prompt.message()).toContain('unsaved changes'); await prompt.dismiss(); await click
    await expect(page).toHaveURL(/draft=property-exact$/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath('onboarding-mobile.png') })
})

test('confirmed properties save interests without reopening identity or processing', async ({ page }) => {
    const initial = draft(); initial.is_draft = false; initial.process_id = 'already-confirmed'
    const state = await setup(page, initial)
    await page.goto(`${path}?draft=property-exact`)
    await expect(page.getByLabel('Homeowner name')).toBeDisabled()
    await page.getByRole('button', { name: 'Test Team', exact: true }).click()
    await page.getByRole('button', { name: 'Save interests', exact: true }).click()
    await expect(page.getByText('Changes saved.', { exact: true })).toBeVisible()
    expect(state.commands).toHaveLength(1)
    expect(state.commands[0].method).toBe('PUT')
    expect(state.commands[0].body).toEqual({ expected_revision: 1, interests: [{ category_id: 'sports', node_id: 'sports.team', parent_id: 'sports' }] })
})

test('confirmation stays confirmed when its follow-up read fails', async ({ page }) => {
    const state = await setup(page); state.confirmReadsFail = true
    await page.goto(`${path}?draft=property-exact`)
    await page.getByRole('button', { name: 'Confirm Property', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Property confirmed', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Confirm Property', exact: true })).toHaveCount(0)
    state.confirmReadsFail = false
    await page.getByRole('button', { name: 'Check saved state', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Reminder processing', exact: true })).toBeVisible()
    expect(state.commands.filter(c => c.pathname.endsWith('/confirm'))).toHaveLength(1)
})

test('attaching a report saves local edits first and blocks confirmation while extraction runs', async ({ page }) => {
    const state = await setup(page); state.completeJobs = false
    await page.goto(`${path}?draft=property-exact`)
    await page.getByLabel('Homeowner name').fill('Saved before attachment')
    await page.getByLabel('Attach PDFs to this property').setInputFiles({ name: 'second.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') })
    await page.getByRole('button', { name: 'Save changes & upload reports' }).click()
    await expect(page.getByRole('button', { name: /Waiting for extraction/ })).toBeDisabled()
    expect(state.commands.map(c => c.method)).toEqual(['PATCH', 'POST'])
    expect(state.review.property_id).toBe('property-exact')
    expect(state.review.identity.client_name).toBe('Saved before attachment')
})
