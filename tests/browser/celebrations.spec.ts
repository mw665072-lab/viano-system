import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page) {
  const state = { writes: [] as { path: string; body: Record<string, unknown> }[] }
  await page.addInitScript(() => {
    localStorage.setItem('userId', 'test-agent'); localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userName', 'Test Agent')
  })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return url.origin === 'http://127.0.0.1:3100' ? route.continue() : route.abort()
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = req.postData() ? req.postDataJSON() as Record<string, unknown> : {}
    expect(req.headers().authorization).toBe('Bearer test-token')
    if (req.method() !== 'GET') state.writes.push({ path, body })
    if (path === '/api/auth/user/me') return send({ id: 'test-agent', first_name: 'Test', last_name: 'Agent', sms_consent: false })
    if (path === '/api/brokerages/me') return send({ membership: null })
    if (path === '/api/billing/status') return send({ has_subscription: false, capabilities: {} })
    if (path === '/api/outreach') return send({ month: '2027-08', pending_update_count: 1, property_count: 1, properties: [{ property_id: 'p1', address: '1 Main St', homeowner: 'Jane', pending_count: 1, next_outreach_on: '2027-08-26' }] })
    return send({ detail: `Unexpected API: ${path}` }, 404)
  })
  return state
}

async function automatic(page: Page) {
  const state = await setup(page)
  const data = { fail: false, empty: false }
  await page.route('**/api/outreach/reconnections', route => route.fulfill({
    status: data.fail ? 500 : 200, contentType: 'application/json', body: JSON.stringify(data.fail ? { detail: 'Temporary failure' } : {
      automatic: true, max_gap_months: 6, reviewed_calendar_year: 2027, fallback_enabled: true, coverage_over_cap: true, events_enabled: true,
      items: data.empty ? [] : [{ item_id: 'm1', property_id: 'p1', homeowner: 'Jane', address: '1 Main St', title: 'National Dog Day', scheduled_on: '2027-08-26', deadline: '2027-09-01', source: 'celebration', matched_interest: 'Dogs', source_url: 'https://example.test/dog', annual_cap_exception: false }],
    }),
  }))
  return { state, data }
}

test('automatic opportunities link into the monthly queue without creating messages', async ({ page }, testInfo) => {
  const { state } = await automatic(page)
  await page.goto('/messages/celebrations')
  await expect(page.getByRole('heading', { name: 'Reconnection opportunities' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Scheduled reconnections' })).toContainText('Matches Dogs')
  await expect(page.getByRole('link', { name: 'View in Monthly Message Queue' })).toHaveAttribute('href', '/messages?month=2027-08&property=p1&item=m1')
  await expect(page.getByRole('button', { name: 'Add to outreach queue' })).toHaveCount(0)
  expect(state.writes).toHaveLength(0)
  await page.screenshot({ path: testInfo.outputPath('reconnections-desktop.png'), fullPage: true })
})

test('the page has no option to link properties and fits a phone', async ({ page }, testInfo) => {
  await automatic(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/messages/celebrations')
  await expect(page.getByRole('list', { name: 'Scheduled reconnections' })).toBeVisible()
  await expect(page.getByText(/link (homes|properties)|same client/i)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('reconnections-mobile.png'), fullPage: true })
})

test('failed reads retry and an empty schedule is explained', async ({ page }) => {
  const { data } = await automatic(page)
  data.fail = true
  await page.goto('/messages/celebrations')
  await expect(page.getByRole('alert').filter({ hasText: 'Could not load reconnections' })).toBeVisible()
  data.fail = false; data.empty = true
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(page.getByText('No additional reconnections are scheduled in the next 12 months.')).toBeVisible()
})
