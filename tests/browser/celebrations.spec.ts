import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page) {
  const state = { linked: false, plans: [] as Record<string, unknown>[], writes: [] as { path: string; body: Record<string, unknown> }[], conflict: false }
  const candidate = { observance_id: 'dog_day', title: 'National Dog Day', starts_on: '2027-08-26', ends_on: '2027-08-26', property_id: 'p1', node_id: 'pets.dogs', matched_interest: 'Dogs', sample_text: 'Happy National Dog Day! Please give Moose a scratch from me.' }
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
    if (path === '/api/billing/status') return send({ has_subscription: false, capabilities: {} })
    if (path === '/api/outreach') return send({ month: '2027-08', pending_update_count: 1, property_count: 1, properties: [{ property_id: 'p1', address: '1 Main St', homeowner: 'Jane', pending_count: 1, next_outreach_on: '2027-08-26' }] })
    if (path === '/api/outreach/items/m1' || path === '/api/outreach/items/m1/prepare') return send({
      item_id: 'm1', property_id: 'p1', address: '1 Main St', homeowner: 'Jane', month: '2027-08', outreach_on: '2027-08-26',
      kind: 'celebration', title: 'National Dog Day', trigger: 'Celebration: National Dog Day', priority: 6, reason: 'Selected interest: Dogs',
      withdrawn: state.plans[0]?.status === 'skipped', draft: { status: 'ready', text: state.plans[0]?.text, rendered_at: '2027-01-01T00:00:00Z' },
      recommendations_available: false, anniversary_year: null, contact: null, celebration: state.plans[0],
    })
    if (path === '/api/celebrations') return send({ clients: state.linked ? [{ client_id: 'c1', name: 'Jane' }] : [], properties: [
      { property_id: 'p1', name: 'Jane', address: '1 Main St', client_id: state.linked ? 'c1' : null },
      { property_id: 'p2', name: 'Jane', address: '2 Main St', client_id: state.linked ? 'c1' : null },
    ] })
    if (path === '/api/celebrations/clients') { state.linked = true; return send({ client_id: 'c1' }) }
    if (path === '/api/celebrations/clients/c1') return send({ client_id: 'c1', name: 'Jane', year: 2027, reviewed_year: 2027, catalog_version: '2027.1', remaining_celebrations: 2-state.plans.filter(p => p.status !== 'skipped').length, remaining_touchpoints: 3, candidates: state.plans.length ? [] : [candidate], plans: state.plans })
    if (path === '/api/celebrations/plans') {
      if (state.conflict) return send({ detail: { code: 'touchpoint_limit', message: 'Existing alerts already use the annual limit.' } }, 409)
      const plan = { ...candidate, ...body, plan_id: 'plan1', item_id: 'm1', client_id: 'c1', status: 'planned', revision: 1, contacted_on: null, catalog_version: '2027.1' }
      state.plans.push(plan); return send(plan)
    }
    if (path === '/api/celebrations/plans/plan1') {
      const p = state.plans[0]
      if (state.conflict) return send({ detail: { code: 'revision_conflict', message: 'This celebration changed. Refresh before editing.' } }, 409)
      expect(body.expected_revision).toBe(p.revision)
      Object.assign(p, { text: body.text, status: body.skip ? 'skipped' : 'planned', revision: Number(p.revision)+1 }); return send(p)
    }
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

test('same-client linking refreshes the schedule and works on mobile', async ({ page }, testInfo) => {
  const { state } = await automatic(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/messages/celebrations')
  await page.getByText('Link properties for the same client', { exact: true }).click()
  await page.getByLabel('Client name', { exact: true }).fill('Jane')
  await page.getByLabel('Jane · 1 Main St', { exact: true }).check()
  await page.getByLabel('Jane · 2 Main St', { exact: true }).check()
  await page.getByRole('button', { name: 'Link selected properties' }).click()
  await expect(page.getByText('All active properties are linked, or no properties are ready yet.')).toBeVisible()
  expect(state.writes.map(w => w.path)).toEqual(['/api/celebrations/clients'])
  expect(state.writes[0].body.property_ids).toEqual(['p1', 'p2'])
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

test('queue editor saves the reviewed wording and refreshes the card', async ({ page }) => {
  const state = await setup(page); state.linked = true
  state.plans.push({ plan_id: 'plan1', item_id: 'm1', client_id: 'c1', property_id: 'p1', observance_id: 'dog_day', title: 'National Dog Day', starts_on: '2027-08-26', ends_on: '2027-08-26', node_id: 'pets.dogs', matched_interest: 'Dogs', status: 'planned', revision: 1, text: 'Happy National Dog Day! Give Moose a scratch from me.', contacted_on: null, catalog_version: '2027.1' })
  await page.goto('/messages?month=2027-08&item=m1')
  await expect(page.getByRole('heading', { name: 'Celebration details' })).toBeVisible()
  await page.getByLabel('Personal message', { exact: true }).fill('Happy National Dog Day! Moose deserves the best seat.')
  await page.getByRole('button', { name: 'Save wording' }).click()
  await expect(page.getByRole('button', { name: 'Save wording' })).toBeDisabled()
  await expect(page.getByText('Happy National Dog Day! Moose deserves the best seat.', { exact: true }).last()).toBeVisible()
  expect(state.writes[0]).toMatchObject({ path: '/api/celebrations/plans/plan1', body: { expected_revision: 1, skip: false } })
  await page.getByRole('button', { name: 'Skip this occasion' }).click()
  await expect(page.getByText('This occasion is skipped.')).toBeVisible()
})
