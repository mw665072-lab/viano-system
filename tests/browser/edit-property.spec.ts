import { test, expect, type Page } from '@playwright/test'
import type { DraftReview, OnboardingJob } from '../../lib/onboarding'

const id = 'home-1'
const editPath = `/manage-properties/${id}/edit`
const job = (job_id: string, kind: OnboardingJob['kind'], status: OnboardingJob['status'], document_id: string | null = null, result: OnboardingJob['result'] = {}): OnboardingJob =>
  ({ job_id, property_id: id, document_id, kind, status, progress: 0, attempts: 1, error: null, retryable: status === 'failed', result })

/** A confirmed property. `legacy`: confirmed in the earlier flow, so it has no editable record yet. */
async function setup(page: Page, { legacy = false, buildFails = false, reportAddress = '1 Main St, Tampa' } = {}) {
  const review: DraftReview = {
    property_id: id, revision: 4, is_draft: false, process_id: 'process-1', reviewed_systems: [], system_preview: [], validation_errors: [], warnings: [],
    identity: { client_name: 'Jane Doe', address: '1 Main St', city: 'Tampa', state: 'FL', zip_code: '33602', inspection_date: '2023-06-01T00:00:00', last_sale_price: null, last_sale_date: null },
    improvements: [{ improvement_id: 'imp-1', category: 'hvac', work_type: 'replacement', scope: 'full', installed_year: 2024 }],
    credits: { status: 'unanswered', types: [] }, interests: [{ category_id: 'pets', node_id: 'pets.dogs', label: 'Dogs', review_status: 'verified', matchable: true }],
    documents: [{ document_id: 'old', filename: 'first-report.pdf', doc_type: 'home_inspection', storage_status: 'uploaded', is_new: false }],
    jobs: [job('first', 'processing', 'completed')], legacy_wins_needing_review: null, interest_counts: {}, saved_interest_count: 1, needs_review_count: 0, dated_improvement_count: 1,
  }
  const state = { review, legacy, writes: [] as { path: string; body: Record<string, unknown> }[], uploads: [] as string[], unexpected: [] as string[], finish: false }
  await page.addInitScript(() => { localStorage.setItem('userId', 'agent'); localStorage.setItem('authToken', 'token'); localStorage.setItem('userName', 'Alex Morgan') })
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    const send = (body: unknown, status = 200) => route.fulfill({ status, json: body })
    const body = request.headers()['content-type']?.includes('json') && request.postData() ? request.postDataJSON() : {}
    if (request.method() !== 'GET' && !path.endsWith('upload-and-extract')) state.writes.push({ path, body })
    if (path === '/api/brokerages/me') return send({ membership: null })
    if (path === '/api/auth/user/me') return send({ user_id: 'agent', first_name: 'Alex', last_name: 'Morgan', role: 'Realtor', sms_consent: false })
    if (path === '/api/billing/status') return send({ has_subscription: true, capabilities: {} })
    if (path === '/api/interests/taxonomy') return send({ catalog_version: 't', categories: [{ category_id: 'pets', label: 'Pets' }], nodes: [] })
    if (path.endsWith('/review')) return state.legacy ? send({ detail: { code: 'legacy_confirmed', message: 'Open first' } }, 409) : send(review)
    if (path.endsWith('/onboarding')) { state.legacy = false; return send(review) }
    if (path.endsWith('/details')) {
      expect(body.expected_revision).toBe(review.revision)
      Object.assign(review, Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'expected_revision'))); review.revision++
      return send(review)
    }
    if (path === '/api/property/upload-and-extract') {
      const kind = url.searchParams.get('doc_type')!
      state.uploads.push(`${kind}:${url.searchParams.get('property_id')}`)
      review.documents.push({ document_id: kind, filename: `${kind}.pdf`, doc_type: kind, storage_status: 'uploaded', is_new: true })
      review.jobs.push(job(`read-${kind}`, 'extraction', 'completed', kind, { identity: { address: reportAddress, inspection_date: '2026-11-20' } }))
      return send({ success: true, property_id: id, upload_id: kind, job_id: `read-${kind}`, status: 'pending' }, 202)
    }
    if (path.endsWith('/rebuild-timeline')) {
      expect(body.expected_revision).toBe(review.revision)
      review.jobs.push(job('build', 'rebuild', 'pending')); return send(review, 202)
    }
    if (path.endsWith('/retry')) { review.jobs.at(-1)!.status = 'retried'; review.jobs.push(job('build-2', 'rebuild', 'pending')); buildFails = false; return send(review.jobs.at(-1), 202) }
    if (path.includes('/extraction-jobs/')) {
      const current = review.jobs.find(item => item.job_id === path.split('/').pop())!
      if (state.finish && current.status === 'pending') {
        if (buildFails) Object.assign(current, { status: 'failed', retryable: true, error: 'We couldn\'t build a timeline from this report. Your current timeline is unchanged; retry, or upload another PDF.' })
        else {
          Object.assign(current, { status: 'completed', progress: 100, result: { summary: { systems_updated: 3, systems_added: 1, systems_kept: 2, systems_removed: 0, messages_replaced: 20, messages_planned: 41 } } })
          review.documents.forEach(doc => { doc.is_new = false }); review.revision++
        }
      }
      return send(current)
    }
    if (/\/documents?\//.test(path) && request.method() === 'DELETE') { review.documents = review.documents.filter(doc => !path.endsWith(doc.document_id)); return send({}) }
    state.unexpected.push(path)
    return send({ detail: 'Not mocked' }, 404)
  })
  return state
}
const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })

test('wins and interests are edited on a confirmed property', async ({ page }, info) => {
  const state = await setup(page)
  await page.goto(editPath)
  await expect(page.getByRole('heading', { name: 'Edit Property', level: 1 }).first()).toBeVisible()
  await expect(page.getByLabel('Homeowner name *')).toHaveCount(0)      // identity is not part of this page
  await page.getByRole('button', { name: /^HVAC/ }).click()
  await page.getByLabel('Installation / work year').fill('2025')
  await page.getByRole('button', { name: 'Seller credit' }).click()
  await page.screenshot({ path: info.outputPath('edit-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByText('Changes saved.')).toBeVisible()
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0].path).toBe(`/api/property/my-properties/${id}/details`)
  expect(Object.keys(state.writes[0].body).sort()).toEqual(['credits', 'expected_revision', 'improvements'])
  expect(state.writes[0].body.improvements).toMatchObject([{ improvement_id: 'imp-1', installed_year: 2025 }])
})

test('both new reports rebuild the timeline with unsaved wins included', async ({ page }, info) => {
  const state = await setup(page)
  await page.goto(editPath)
  await page.getByRole('button', { name: 'Seller credit' }).click()     // not saved by hand: uploading saves it first
  const section = page.locator('#new-report')
  await section.getByLabel('4-point inspection PDF').setInputFiles(pdf('four.pdf'))
  await section.getByLabel('Home inspection PDF').setInputFiles(pdf('home.pdf'))
  await section.getByRole('button', { name: 'Upload both reports' }).click()
  await expect(section.getByLabel('Inspection date on the new report')).toHaveValue('2026-11-20')
  expect(state.uploads).toEqual([`4point:${id}`, `home_inspection:${id}`])
  await page.screenshot({ path: info.outputPath('ready.png'), fullPage: true })
  await section.getByRole('button', { name: 'Build new timeline' }).click()
  await expect(section.getByText('Building your new timeline')).toBeVisible()
  await expect(section.getByText(/current messages stay in place/)).toBeVisible()
  await expect(section.getByRole('button', { name: /Upload/ })).toHaveCount(0)
  state.finish = true
  await expect(section.getByText(/41 messages planned · 4 systems from the report · 2 kept/)).toBeVisible({ timeout: 20_000 })
  expect(state.writes.map(write => write.path.split('/').pop())).toEqual(['details', 'rebuild-timeline'])
  expect(state.writes[1].body).toEqual({ expected_revision: 5, document_ids: ['4point', 'home_inspection'], inspection_date: '2026-11-20' })
})

test('one report is enough; an old date or another address is caught', async ({ page }) => {
  await setup(page, { reportAddress: '99 Other Rd, Tampa' })
  await page.goto(editPath)
  const section = page.locator('#new-report'), build = section.getByRole('button', { name: 'Build new timeline' })
  await section.getByLabel('4-point inspection PDF').setInputFiles(pdf('four.pdf'))
  await section.getByRole('button', { name: 'Upload report' }).click()
  await expect(section.getByRole('alert')).toContainText('99 Other Rd')
  await expect(build).toBeEnabled()
  await section.getByLabel('Inspection date on the new report').fill('2020-01-01')
  await expect(section.getByText(/older than the report on file/)).toBeVisible()
  await expect(build).toBeDisabled()
  await section.getByRole('button', { name: 'Remove 4point.pdf' }).click()
  await expect(section.getByLabel('4-point inspection PDF')).toBeVisible()
  await expect(build).toHaveCount(0)
})

test('a failed build keeps the timeline and can be retried', async ({ page }) => {
  const state = await setup(page, { buildFails: true })
  await page.goto(editPath)
  const section = page.locator('#new-report')
  await section.getByLabel('Home inspection PDF').setInputFiles(pdf('home.pdf'))
  await section.getByRole('button', { name: 'Upload report' }).click()
  await section.getByRole('button', { name: 'Build new timeline' }).click()
  state.finish = true
  await expect(section.getByText(/current timeline is unchanged/)).toBeVisible({ timeout: 20_000 })
  await section.getByRole('button', { name: 'Retry building' }).click()
  await expect(section.getByText(/41 messages planned/)).toBeVisible({ timeout: 20_000 })
})

test('a property from the earlier flow opens for editing, and fits a phone', async ({ page }, info) => {
  const state = await setup(page, { legacy: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(editPath)
  await expect(page.getByRole('button', { name: /^HVAC/ })).toBeVisible()
  await expect(page.locator('#new-report')).toBeVisible()
  expect(new Set(state.writes.map(write => write.path.split('/').pop()))).toEqual(new Set(['onboarding']))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('edit-phone.png') })
  await page.locator('#new-report').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('report-phone.png') })
})

test('a slow property shows the edit layout, then opens at the new report', async ({ page }, info) => {
  await setup(page)
  let release = () => {}
  const held = new Promise<void>(resolve => { release = resolve })
  let asked = false
  await page.route('**/review', async route => { asked = true; await held; await route.fallback() })
  // The interests arrive last and make the page much taller.
  let sendInterests = () => {}
  const interests = new Promise<void>(resolve => { sendInterests = resolve })
  await page.route('**/api/interests/taxonomy', async route => {
    await interests
    await route.fulfill({ json: { catalog_version: 't', nodes: [], categories: Array.from({ length: 16 }, (_, i) => ({ category_id: `c${i}`, label: `Category ${i}` })) } })
  })
  await page.goto(`${editPath}#new-report`)
  const loading = page.getByRole('status', { name: 'Loading property details' })
  await expect(loading.getByRole('heading', { name: 'Client interests' })).toBeVisible()
  await expect.poll(() => asked).toBe(true)   // the editor itself is loading now, not only the page shell
  await expect(loading).toBeVisible()
  await expect(page.getByText('Property review')).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('edit-loading.png') })
  release()
  await expect(loading).toHaveCount(0)
  const report = page.getByRole('heading', { name: 'New inspection report' })
  await expect(report).toBeInViewport()
  sendInterests()
  await expect(page.getByText('Category 15')).toBeAttached()
  await expect(report).toBeInViewport()
  // Once the user scrolls, the page is theirs.
  await page.mouse.move(700, 500)
  await page.mouse.wheel(0, -5000)
  await expect(report).not.toBeInViewport()
  await page.getByRole('button', { name: 'Add interest' }).first().click()
  await expect(report).not.toBeInViewport()
})

test('a property that fails to load can be tried again', async ({ page }) => {
  await setup(page)
  let fail = true
  await page.route('**/review', route => fail ? route.fulfill({ status: 500, json: { detail: 'Down' } }) : route.fallback())
  await page.goto(editPath)
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'New inspection report' })).toBeVisible()
})

test('a second click unselects an empty improvement and asks before removing a filled one', async ({ page }, info) => {
  const state = await setup(page)
  await page.goto(editPath)
  const roof = page.getByRole('button', { name: 'Roof', exact: true })
  await roof.click()
  await expect(roof).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Roof details' })).toBeVisible()
  await roof.click()
  await expect(roof).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('heading', { name: 'Roof details' })).toHaveCount(0)
  await expect(page.getByText('All changes saved')).not.toHaveCount(0)

  const hvac = page.getByRole('button', { name: /^HVAC/ }), prompt = page.getByText('Unselect HVAC?')
  await hvac.click()
  await expect(prompt).toHaveCount(0)
  await hvac.click()
  await expect(prompt).toBeVisible()
  await page.screenshot({ path: info.outputPath('remove-prompt.png') })
  await page.getByRole('button', { name: 'Keep it' }).click()
  await expect(prompt).toHaveCount(0)
  await expect(page.getByLabel('Installation / work year')).toHaveValue('2024')
  await page.getByRole('button', { name: 'Remove HVAC' }).click()
  await page.getByRole('button', { name: 'Yes, remove' }).click()
  await expect(hvac).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByText('Changes saved.')).toBeVisible()
  expect(state.writes.at(-1)!.body.improvements).toEqual([])
})

test('leaving the editor returns to the client list on a wide screen and to the property on a small one', async ({ page }) => {
  await setup(page)
  const list = 'filter=attention&page=2'
  await page.goto(`${editPath}?${list}`)
  await page.getByRole('link', { name: 'Back to property' }).last().click()
  await expect(page).toHaveURL(url => url.pathname === '/manage-properties' && url.search === `?${list}&id=${id}`)
  await page.goto(`${editPath}?${list}`)
  await page.getByRole('button', { name: 'Seller credit' }).click()
  await page.getByRole('button', { name: 'Save & exit' }).click()
  await expect(page).toHaveURL(url => url.pathname === '/manage-properties' && url.searchParams.get('id') === id)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`${editPath}?${list}`)
  await page.getByRole('link', { name: 'Back to property' }).last().click()
  await expect(page).toHaveURL(url => url.pathname === `/manage-properties/${id}` && url.search === `?${list}`)
})
