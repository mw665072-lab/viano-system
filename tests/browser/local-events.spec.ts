import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, status = 'not_searched') {
  const event = { candidate_id: 'ev1', source: 'ticketmaster', name: 'Jazz evening', date: '2026-12-20', time: '19:00', venue: 'Music Hall', address: '100 Main St, Tampa, FL', url: 'https://example.org/jazz', distance_miles: 3.5, matched_interests: ['music.jazz'] }
  const state = { status, selected: false, searched: false, empty: false, error: false, prepared: true, writes: [] as { path: string; body: Record<string, unknown> }[] }
  const discovery = () => ({ status: state.status, scheduled_on: '2026-12-10', available_on: '2026-11-26', start_date: '2026-12-11', end_date: '2027-01-09', radius_miles: 25, search_id: state.searched ? 's1' : null, has_selection: state.selected, candidates: state.status === 'ready' && !state.empty ? [event] : [], selected: state.selected && state.status === 'ready' ? event : null, providers: state.searched ? { ticketmaster: 'ok', openai_web: 'not_configured' } : {} })
  const draft = () => state.selected ? 'Hi Jane. Thought you might enjoy Jazz evening. Details: https://example.org/jazz' : 'Hi Jane, how is the home?'
  await page.addInitScript(() => { localStorage.setItem('userId', 'agent'); localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userName', 'Test Agent') })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return url.origin === 'http://127.0.0.1:3100' ? route.continue() : route.abort()
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = req.postData() ? req.postDataJSON() as Record<string, unknown> : {}
    expect(req.headers().authorization).toBe('Bearer test-token')
    if (req.method() !== 'GET') state.writes.push({ path, body })
    if (path === '/api/auth/user/me') return send({ id: 'agent', first_name: 'Test', last_name: 'Agent', sms_consent: false })
    if (path === '/api/brokerages/me') return send({ membership: null })
    if (path === '/api/billing/status') return send({ has_subscription: true, capabilities: {} })
    if (path === '/api/outreach') return send({ month: '2026-12', pending_update_count: 1, property_count: 1, properties: [{ property_id: 'p1', address: '1 Main St', homeowner: 'Jane', pending_count: 1, next_outreach_on: '2026-12-10' }] })
    if (path === '/api/outreach/items/m1' || path === '/api/outreach/items/m1/prepare') {
      if (path.endsWith('/prepare')) state.prepared = true
      return send({ item_id: 'm1', property_id: 'p1', address: '1 Main St', homeowner: 'Jane', month: '2026-12', outreach_on: '2026-12-10', kind: 'check_in', title: 'Relationship Check-In', trigger: 'Relationship Check-In', priority: 6, withdrawn: false, draft: { status: state.prepared ? 'ready' : 'not_prepared', text: state.prepared ? draft() : null, rendered_at: '2026-12-02T12:00:00Z' }, recommendations_available: false, contact: null, events: discovery() })
    }
    if (path.endsWith('/events/search')) {
      if (state.error) return send({ detail: { code: 'event_search_cooldown', message: 'Search was recently run. Try again after one hour.' } }, 409)
      state.searched = true; state.status = 'ready'; state.prepared = false
      return send(discovery())
    }
    if (path.endsWith('/events/select')) { state.selected = body.candidate_id !== null; state.prepared = false; return send(discovery()) }
    if (path.endsWith('/copy')) return send({ item_id: 'm1', text: draft(), draft_rendered_at: '2026-12-02T12:00:00Z' })
    return send({ detail: `Unexpected API: ${path}` }, 404)
  })
  return state
}

test('explicit search, source review, selected draft and normal-check-in fallback', async ({ page }, testInfo) => {
  const state = await setup(page)
  await page.goto('/messages?month=2026-12&item=m1')
  const region = page.getByRole('region', { name: 'Local event suggestions' })
  await expect(region).toBeVisible()
  expect(state.writes).toEqual([])
  await region.getByRole('button', { name: 'Find matching events' }).click()
  await expect(region.getByRole('link', { name: 'Review source (Ticketmaster)' })).toHaveAttribute('href', 'https://example.org/jazz')
  await expect(region.getByRole('button', { name: 'Use this event' })).toBeDisabled()
  await region.getByRole('checkbox').check()
  await region.getByRole('button', { name: 'Use this event' }).click()
  await expect(region.getByText('Selected for this draft')).toBeVisible()
  await expect(page.getByText('Hi Jane. Thought you might enjoy Jazz evening. Details: https://example.org/jazz', { exact: true })).toBeVisible()
  expect(state.writes.find(w => w.path.endsWith('/events/select'))?.body).toEqual({ search_id: 's1', candidate_id: 'ev1', reviewed: true })
  await page.screenshot({ path: testInfo.outputPath('event-review.png'), fullPage: true })
  await region.getByRole('button', { name: 'Use normal check-in' }).click()
  await expect(page.getByText('Hi Jane, how is the home?', { exact: true })).toBeVisible()
  expect(state.writes.some(w => /send|complete|contact/.test(w.path))).toBe(false)
})

test('empty results and cooldown keep the normal draft available on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = await setup(page); state.empty = true
  await page.goto('/messages?month=2026-12&item=m1')
  await page.getByRole('button', { name: 'Find matching events' }).click()
  await expect(page.getByText('No matching nearby events found. Your normal check-in is still available.')).toBeVisible()
  state.error = true
  await page.getByLabel('Event distance').selectOption('50')
  await page.getByRole('button', { name: 'Find matching events' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Try again after one hour' })).toBeVisible()
  await expect(page.getByText('Hi Jane, how is the home?', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('future reconnects cannot search before the preparation window', async ({ page }) => {
  const state = await setup(page, 'too_early')
  await page.goto('/messages?month=2026-12&item=m1')
  await expect(page.getByRole('button', { name: 'Find matching events' })).toBeDisabled()
  await expect(page.getByText(/Event search opens on/)).toBeVisible()
  expect(state.writes).toEqual([])
})
