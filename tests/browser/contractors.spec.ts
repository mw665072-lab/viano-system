import { expect, test, type Page } from '@playwright/test'

const trade = { key: 'plumbing', label: 'Plumbing', plural: 'plumbers', icon: 'pipe' }
const trades = [
  { key: 'roofing', label: 'Roofing', plural: 'roofers', icon: 'roof' },
  trade,
  { key: 'handyman', label: 'Handyman', plural: 'handymen', icon: 'hammer' },
  { key: 'hvac', label: 'HVAC', plural: 'HVAC contractors', icon: 'fan' },
  { key: 'electrical', label: 'Electrical', plural: 'electricians', icon: 'zap' },
  { key: 'water_heater', label: 'Water heater', plural: 'water heater installers', icon: 'droplet' },
  { key: 'cleaning', label: 'Cleaning', plural: 'house cleaners', icon: 'sparkles' },
  { key: 'movers', label: 'Movers', plural: 'movers', icon: 'truck' },
  { key: 'general_contractor', label: 'General contractor', plural: 'general contractors', icon: 'hard-hat' },
  { key: 'windows', label: 'Windows', plural: 'window installers', icon: 'panels-top-left' },
  { key: 'painting', label: 'Painting', plural: 'painters', icon: 'paint-roller' },
  { key: 'landscaping', label: 'Landscaping', plural: 'landscapers', icon: 'trees' },
  { key: 'pest_control', label: 'Pest control', plural: 'pest control companies', icon: 'bug' },
  { key: 'pool_service', label: 'Pool service', plural: 'pool service companies', icon: 'waves' },
  { key: 'garage_door', label: 'Garage door', plural: 'garage door companies', icon: 'warehouse' },
  { key: 'fencing', label: 'Fencing', plural: 'fence installers', icon: 'fence' },
  { key: 'appliance_repair', label: 'Appliance repair', plural: 'appliance repair companies', icon: 'wrench' },
  { key: 'insurance', label: 'Insurance', plural: 'homeowners insurance agencies', icon: 'shield' },
  { key: 'test', label: 'Other service', plural: 'other services', icon: 'toString' },
]
const location = { street: '1 Main St', city: 'Tampa', state: 'FL', zip: '33602', lat: 27.95, lng: -82.45 }
const names = ['Bay Plumbing', 'Palmetto Plumbing', 'Gulf Coast Plumbing', 'Main Street Plumbing']
const urls = [
  'https://maps.app.goo.gl/BayPlumbing',
  'https://www.google.com/maps?cid=234567890&entry=ttu',
  'https://maps.google.com/?cid=345678901',
  'https://www.google.com/maps/place/Main+Street+Plumbing?cid=456789012',
]
const address = '1 Main St, Tampa, FL 33602'

async function setup(page: Page, { theme = 'light', denied = false, failShare = false, plan = 'core', legacy = false, clipboardSpy = true } = {}) {
  const searches: Record<string, string | number>[] = []
  const shares: { search_id: string; client_id: string | null; place_ids: string[]; message: string }[] = []
  await page.addInitScript(({ theme, clipboardSpy }) => {
    localStorage.setItem('theme', theme)
    localStorage.setItem('userId', 'contractor-test')
    localStorage.setItem('authToken', 'contractor-token')
    if (!clipboardSpy) return
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => {
      const state = window as Window & { copiedText?: string; copyCount?: number }
      state.copiedText = text
      state.copyCount = (state.copyCount ?? 0) + 1
    } } })
  }, { theme, clipboardSpy })
  await page.route('**/api/**', async route => {
    const { pathname } = new URL(route.request().url())
    const send = (body: unknown, status = 200) => route.fulfill({ status, json: body })
    const capabilities = legacy ? {} : { contractor_search: { allowed: true, reason: null, next_boundary: null } }
    if (pathname.startsWith('/api/contractors/')) expect(route.request().headers().authorization).toBe('Bearer contractor-token')
    switch (pathname) {
      case '/api/auth/user/me': return send({ user_id: 'contractor-test', first_name: 'David', last_name: 'Citro', role: 'agent', capabilities: { paid: true, features: capabilities } })
      case '/api/brokerages/me': return send({ membership: null })
      case '/api/billing/status': return send({ plan, plan_name: plan, status: 'active', funding_source: plan === 'brokerage' ? 'brokerage' : 'individual', capabilities })
      case '/api/celebrations': return send({
        clients: [{ client_id: 'client-1', name: 'Andy Hoffman' }],
        properties: [{ property_id: 'home-1', name: 'Andy Hoffman', address: '1 Main St', client_id: 'client-1' },
          { property_id: 'home-2', name: 'Andy Hoffman', address: '2 Palm Ave', client_id: 'client-1' }],
      })
      case '/api/contractors/trades': return send(trades)
      case '/api/contractors/search': {
        const body = route.request().postDataJSON()
        searches.push(body)
        if (denied) return send({ code: 'feature_locked', required_plan: 'core' }, 403)
        if (body.client_id && !body.property_id) return send({ code: 'property_required' }, 422)
        const confirmed = Boolean(body.client_id)
        const results = names.map((name, index) => ({
          name, place_id: `place-${index + 1}`, rank: index + 1, gbp_url: urls[index],
          rating: 4.7, review_count: 80 + index, distance_mi: [6.4, 12.3, 19.3, 2.3][index], city: 'Tampa',
          phone: '(813) 555-0100', licensed: null, agent_feedback: null,
          free_estimates: { value: confirmed && index < 3, source: confirmed && index < 3 ? 'website' : null, checked_at: null },
        }))
        return send({ search_id: confirmed ? 'search-client' : 'search-address', location, trade, radius_mi: 25, results,
          client: confirmed ? { id: body.client_id, first_name: 'Andy', full_name: 'Andy Hoffman' } : null,
          counts: { total: 4, free_estimates: confirmed ? 3 : 0, other: confirmed ? 1 : 4 },
          auto_pick: confirmed ? ['place-1', 'place-2', 'place-3'] : [],
        })
      }
      case '/api/contractors/share': {
        shares.push(route.request().postDataJSON())
        return failShare && shares.length === 1 ? send({ code: 'provider_unavailable' }, 503) : send({ ok: true })
      }
      default: return send({}, 404)
    }
  })
  return { searches, shares }
}

async function searchClient(page: Page) {
  await page.getByRole('button', { name: /Choose a client|Andy Hoffman Change/ }).click()
  await page.getByRole('dialog', { name: 'Search clients' }).getByRole('button', { name: /Andy Hoffman/ }).click()
  await page.getByRole('button', { name: 'Plumbing', exact: true }).click()
  // On phones the trade chip is an explicit search action.
  if (page.viewportSize()!.width >= 768) await page.getByRole('button', { name: 'Search plumbers', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Contractor results' }).getByRole('alert')).toContainText('Choose the home')
  await page.getByRole('button', { name: 'Search near 1 Main St' }).click()
  await expect(page.getByRole('heading', { name: 'Top-rated plumbers near Tampa, FL' })).toBeVisible()
}

async function searchAddress(page: Page) {
  await page.getByRole('button', { name: 'Street address' }).click()
  await page.getByRole('textbox', { name: 'Complete street address' }).fill(address)
  await page.getByRole('button', { name: 'Plumbing', exact: true }).click()
  await page.getByRole('button', { name: 'Search plumbers near 33602' }).click()
}

const clipboard = (page: Page) => page.evaluate(() => {
  const state = window as Window & { copiedText?: string; copyCount?: number }
  return { text: state.copiedText, count: state.copyCount }
})

test('Core client search, property retry, rank and exact clipboard logging retry', async ({ page }) => {
  const { searches, shares } = await setup(page, { failShare: true })
  await page.goto('/contractors?client=client-1&trade=plumbing')
  await expect(page.getByRole('button', { name: /Andy Hoffman Change/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Plumbing', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(searches).toHaveLength(0)
  await expect(page.getByRole('button', { name: 'Contractors', exact: true })).toHaveAttribute('aria-current', 'page')
  await searchClient(page)
  expect(searches).toEqual([
    { client_id: 'client-1', trade: 'plumbing', radius_mi: 25 },
    { client_id: 'client-1', property_id: 'home-1', trade: 'plumbing', radius_mi: 25 },
  ])
  const shortlist = page.getByRole('list', { name: 'Selected contractors' })
  await expect(shortlist.getByRole('listitem')).toHaveCount(3)
  await expect(page.getByRole('link', { name: 'Google reviews' }).nth(1)).toHaveAttribute('href', urls[1])
  await page.getByRole('button', { name: 'Remove Palmetto Plumbing' }).click()
  await page.getByRole('button', { name: 'Add Main Street Plumbing' }).click()
  await page.getByRole('button', { name: 'Add Palmetto Plumbing' }).click()
  await expect(shortlist.getByRole('listitem')).toHaveText(names.map(name => new RegExp(name)))
  await page.getByRole('textbox', { name: 'Message to Andy' }).fill('Hi Andy, here are the companies we discussed.')
  await page.getByRole('button', { name: 'Free estimates only' }).click()
  await expect(page.getByRole('button', { name: 'Add Main Street Plumbing' })).toHaveCount(0)
  await expect(shortlist.getByRole('listitem')).toHaveCount(4)
  await page.getByRole('button', { name: 'Copy message + list' }).click()
  await expect(page.getByRole('button', { name: 'Retry logging' })).toBeVisible()
  await expect(page.getByText('Copied', { exact: true })).toBeVisible()
  const copy = await clipboard(page)
  expect(copy.count).toBe(1)
  expect(copy.text?.split('\n\n').slice(1)).toEqual(names.map((name, index) =>
    `${index + 1}. ${name} · 4.7★ (${80 + index} reviews)${index < 3 ? ' · Free estimates advertised' : ''}\nReviews: ${urls[index]}`))
  expect(shares[0]).toEqual({ search_id: 'search-client', client_id: 'client-1', place_ids: ['place-1', 'place-2', 'place-3', 'place-4'], message: copy.text })
  await page.getByRole('button', { name: 'Remove Bay Plumbing' }).click()
  await page.getByRole('button', { name: 'Retry logging' }).click()
  await expect(page.getByText('Share logged.', { exact: true })).toBeVisible()
  expect(shares).toEqual([shares[0], shares[0]])
  expect(await clipboard(page)).toEqual(copy)
  expect(searches).toHaveLength(2)
})

test('address-only search leaves empty auto-pick empty and logs null client', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const { searches, shares } = await setup(page, { legacy: true, clipboardSpy: false })
  await page.goto('/contractors')
  await searchAddress(page)
  await expect(page.getByText('No free estimates are confirmed yet.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy message + list' })).toBeDisabled()
  await expect(page.getByText('Free estimates advertised', { exact: true })).toHaveCount(0)
  await expect(page.getByText('License verified', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Add Main Street Plumbing' }).click()
  await page.getByRole('button', { name: 'Add Bay Plumbing' }).click()
  await page.getByRole('button', { name: 'Copy message + list' }).click()
  await expect(page.getByText('Share logged.', { exact: true })).toBeVisible()
  expect(searches).toEqual([{ address, trade: 'plumbing', radius_mi: 25 }])
  const [share] = shares
  expect(share.client_id).toBeNull()
  expect(share.place_ids).toEqual(['place-1', 'place-4'])
  const systemClipboard = await page.evaluate(() => navigator.clipboard.readText())
  // Windows converts LF to CRLF at the system clipboard boundary.
  expect(systemClipboard.replace(/\r\n/g, '\n')).toBe(share.message)
  expect(share.message).toMatch(/^Hi there,/)
  expect(share.message).not.toContain('free estimates')
})

for (const plan of ['pro', 'elite', 'brokerage']) {
  test(`${plan} can access the trade grid`, async ({ page }) => {
    await setup(page, { plan })
    await page.goto('/contractors')
    await expect(page.getByRole('button', { name: 'Plumbing', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Other service', exact: true })).toBeVisible()
  })
}

for (const theme of ['light', 'dark']) {
  test(`contractors desktop and mobile previews in ${theme}`, async ({ page }, testInfo) => {
    await setup(page, { theme })
    await page.setViewportSize({ width: 1440, height: 1050 })
    await page.goto('/contractors')
    await searchClient(page)
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
    await page.screenshot({ path: testInfo.outputPath(`desktop-${theme}.png`) })
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByRole('link', { name: '‹ Profile' })).toBeVisible()
    expect(await page.locator('main').evaluate(main => main.scrollWidth <= main.clientWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`mobile-results-${theme}.png`) })
    await page.getByRole('button', { name: 'Review & copy' }).click()
    await expect(page.getByRole('heading', { name: 'Ready-to-send list' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`mobile-review-${theme}.png`) })
    await page.setViewportSize({ width: 360, height: 844 })
    expect(await page.locator('main').evaluate(main => main.scrollWidth <= main.clientWidth)).toBe(true)
    await page.getByRole('button', { name: '‹ Results' }).click()
    await expect(page.getByRole('heading', { name: 'Top-rated plumbers near Tampa, FL' })).toBeVisible()
  })

  test(`server 403 shows Core upgrade in ${theme}`, async ({ page }, testInfo) => {
    await setup(page, { theme, denied: true })
    await page.setViewportSize({ width: 1440, height: 1050 })
    await page.goto('/contractors')
    await searchAddress(page)
    await expect(page.getByText('Contractors is on Core and up.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Upgrade plan', exact: true }).last()).toBeVisible()
    await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
    await page.screenshot({ path: testInfo.outputPath(`desktop-locked-${theme}.png`) })
  })
}
