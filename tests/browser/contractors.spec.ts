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

async function setup(page: Page, { theme = 'light', denied = false, failShare = false, plan = 'core', legacy = false, clipboardSpy = true, noLinkedClients = false } = {}) {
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
      case '/api/property/my-properties': return send([
        { property_id: 'home-1', client_name: 'Andy Hoffman', address: '1 Main St', city: 'Tampa', state: 'FL', zip_code: '33602', status: 'active' },
        { property_id: 'home-2', client_name: 'Andy Hoffman', address: '2 Palm Ave', city: 'Tampa', state: 'FL', zip_code: '33602', status: 'active' },
        { property_id: 'home-3', client_name: 'Robin Parker', address: '3 Bay Ave', city: 'Tampa', state: 'FL', zip_code: '33602', status: 'active' },
        { property_id: 'home-4', client_name: 'Morgan Lee', address: '4 Main St', status: 'active' },
        { property_id: 'home-5', client_name: 'Taylor Stone', address: '5 Main St', status: 'active' },
        { property_id: 'draft-home', client_name: 'Draft Client', address: '4 Bay Ave', status: 'active', is_draft: true },
        { property_id: 'old-home', client_name: 'Former Client', address: '5 Bay Ave', status: 'transferred' },
      ])
      case '/api/celebrations': return send(noLinkedClients ? { clients: [], properties: [] } : {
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
  await page.getByRole('button', { name: 'Choose a client', exact: true }).click()
  await page.getByRole('dialog', { name: 'Search clients' }).getByRole('button', { name: /Andy Hoffman/ }).click()
  await page.getByRole('button', { name: 'Plumbing', exact: true }).click()
  // On phones the trade chip is an explicit search action.
  if (page.viewportSize()!.width >= 768) await page.getByRole('button', { name: 'Search plumbers', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Contractor results' }).getByRole('alert')).toContainText('Choose the home')
  await page.getByRole('button', { name: 'Search near 1 Main St' }).click()
  await expect(page.getByRole('heading', { name: 'Top-rated plumbers near Tampa, FL' })).toBeVisible()
  const homes = page.getByRole('group', { name: 'Choose a property' })
  await expect(homes.getByRole('button', { name: '1 Main St' })).toHaveAttribute('aria-pressed', 'true')
  await expect(homes.getByRole('button', { name: '1 Main St' }).locator('svg')).toHaveCount(1)
  await expect(homes.getByRole('button', { name: '2 Palm Ave' })).toBeVisible()
  await expect(homes.getByRole('button', { name: '2 Palm Ave' }).locator('svg')).toHaveCount(0)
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
  await expect(page.getByRole('list', { name: 'Quick client choices' }).getByRole('button', { name: /Andy Hoffman/ })).toHaveAttribute('aria-pressed', 'true')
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
  const preview = page.getByRole('list', { name: 'Message entries' })
  await expect(preview).not.toContainText('https://')
  await expect(preview.getByRole('link', { name: 'Read Google reviews for Bay Plumbing' })).toHaveAttribute('href', urls[0])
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

test('shows the first three clients and lets you choose anyone from the picker', async ({ page }) => {
  const { searches } = await setup(page)
  await page.goto('/contractors')
  const shortcuts = page.getByRole('list', { name: 'Quick client choices' })
  await expect(shortcuts.getByRole('button')).toHaveText([/Andy Hoffman/, /Morgan Lee/, /Robin Parker/])
  await shortcuts.getByRole('button', { name: /Morgan Lee/ }).click()
  await expect(shortcuts.getByRole('button')).toHaveCount(3)
  await expect(shortcuts.getByRole('button', { name: /Morgan Lee/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(shortcuts.getByRole('button', { name: /Andy Hoffman/ })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Choose a client', exact: true }).click()
  await page.getByRole('dialog', { name: 'Search clients' }).getByRole('button', { name: /Taylor Stone/ }).click()
  await expect(shortcuts.getByRole('button')).toHaveText([/Andy Hoffman/, /Morgan Lee/, /Robin Parker/, /Taylor Stone/])
  await expect(shortcuts.getByRole('button', { name: /Taylor Stone/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(shortcuts.getByRole('button', { name: /Morgan Lee/ })).toHaveAttribute('aria-pressed', 'false')
  expect(searches).toHaveLength(0)
})

test('selected property keeps the others selectable and is marked by more than colour', async ({ page }) => {
  const { searches } = await setup(page)
  await page.goto('/contractors?client=client-1&trade=plumbing')
  await page.getByRole('button', { name: 'Choose from 2 linked properties' }).click()
  const homes = page.getByRole('group', { name: 'Choose a property' })
  const [first, second] = [homes.getByRole('button', { name: '1 Main St' }), homes.getByRole('button', { name: '2 Palm Ave' })]
  for (const [pick, other] of [[first, second], [second, first]]) {
    await pick.click()
    await expect(pick).toHaveAttribute('aria-pressed', 'true')
    await expect(pick.locator('svg')).toHaveCount(1)
    await expect(other).toHaveAttribute('aria-pressed', 'false')
    await expect(other.locator('svg')).toHaveCount(0)
    await expect(other).toBeEnabled()
  }
  expect(searches).toHaveLength(0)
})

test('search errors and results are brought into view when the Search button is far from them', async ({ page }) => {
  await page.setViewportSize({ width: 836, height: 600 })
  const { searches } = await setup(page)
  let fail = true
  await page.route('**/api/contractors/search', route => fail ? route.fulfill({ status: 503, json: { code: 'provider_unavailable' } }) : route.fallback())
  await page.goto('/contractors')
  await page.getByRole('button', { name: 'Street address' }).click()
  await page.getByRole('textbox', { name: 'Complete street address' }).fill(address)
  await page.getByRole('button', { name: 'Plumbing', exact: true }).click()
  const search = page.getByRole('button', { name: 'Search plumbers near 33602' })
  const results = page.getByRole('region', { name: 'Contractor results' })
  const heading = results.getByRole('heading', { level: 2 })
  for (const outcome of ['error', 'results']) {
    fail = outcome === 'error'
    await search.evaluate(element => element.scrollIntoView({ block: 'end' }))
    await expect(heading).not.toBeInViewport()
    await search.click()
    if (outcome === 'error') await expect(results.getByRole('alert')).toBeInViewport()
    else await expect(heading).toHaveText('Top-rated plumbers near Tampa, FL')
    await expect(heading).toBeInViewport()
    await expect(heading).toBeFocused()
  }
  expect(searches).toHaveLength(1)
})

test('Manage Properties clients can search and copy without a linked client record', async ({ page }) => {
  const { searches, shares } = await setup(page, { noLinkedClients: true })
  await page.goto('/contractors')
  await page.getByRole('button', { name: 'Choose a client' }).click()
  const picker = page.getByRole('dialog', { name: 'Search clients' })
  await expect(picker.getByRole('button', { name: /Robin Parker.*3 Bay Ave/ })).toBeVisible()
  await expect(picker.getByRole('button', { name: /Andy Hoffman/ })).toHaveCount(2)
  await expect(picker.getByRole('button', { name: /Draft Client|Former Client/ })).toHaveCount(0)
  await picker.getByRole('button', { name: /Robin Parker/ }).click()
  await page.getByRole('button', { name: 'Plumbing', exact: true }).click()
  await page.getByRole('button', { name: 'Search plumbers', exact: true }).click()
  await page.getByRole('button', { name: 'Add Bay Plumbing' }).click()
  await expect(page.getByRole('textbox', { name: 'Message to Robin' })).toHaveValue(/^Hi Robin,/)
  await page.getByRole('button', { name: 'Copy message + list' }).click()
  await expect(page.getByText('Share logged.', { exact: true })).toBeVisible()
  expect(searches).toEqual([{ address: '3 Bay Ave, Tampa, FL 33602', trade: 'plumbing', radius_mi: 25 }])
  expect(shares[0].client_id).toBeNull()
  expect(shares[0].message).toContain(urls[0])
})

test('website checks update the open list and share without a second search', async ({ page }) => {
  const { searches, shares } = await setup(page)
  await page.route('**/api/contractors/search', async route => {
    const body = route.request().postDataJSON()
    searches.push(body)
    await route.fulfill({ json: {
      search_id: 'pending', client: null, location, trade, radius_mi: 25,
      counts: { total: 2, free_estimates: 0, other: 2 }, pending_estimates: ['place-2'], auto_pick: [],
      results: names.slice(0, 2).map((name, index) => ({
        name, rank: index + 1, place_id: `place-${index + 1}`, gbp_url: urls[index],
        rating: 4.7, review_count: 80, distance_mi: index + 1, city: 'Tampa', phone: '',
        free_estimates: { value: false, source: null, checked_at: null }, licensed: null,
      })),
    } })
  })
  await page.route('**/api/contractors/estimates', route => route.fulfill({ json: {
    search_id: 'updated', offers: { 'place-2': { value: true, source: 'website', checked_at: null } },
  } }))
  await page.goto('/contractors')
  await searchAddress(page)
  await expect(page.getByText('1 company advertises free estimates.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Selected contractors' })).toContainText('Palmetto Plumbing')
  await page.getByRole('button', { name: 'Copy message + list' }).click()
  await expect(page.getByText('Share logged.', { exact: true })).toBeVisible()
  expect(shares[0].search_id).toBe('updated')
  expect(shares[0].message).toContain(urls[1])
  expect(searches).toHaveLength(1)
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
    for (const width of [1655, 1366, 1200, 1024, 768, 360]) {
      await page.setViewportSize({ width, height: 768 })
      const main = page.locator('main')
      const services = page.getByRole('group', { name: 'Services', exact: true })
      const sizes = await services.getByRole('button').evaluateAll(cards =>
        cards.map(card => [card.clientWidth, card.clientHeight]))
      for (const [w, h] of sizes) {
        expect(Math.abs(w - sizes[0][0])).toBeLessThanOrEqual(1)
        expect(h).toBe(sizes[0][1])
      }
      if (width >= 768) {
        expect(await services.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(3)
      }
      expect(await main.evaluate(el => el.scrollWidth - el.clientWidth), `width ${width}`).toBeLessThanOrEqual(1)
      if (width >= 1200) {
        expect(await main.evaluate(el => el.scrollHeight - el.clientHeight), `height at ${width}`).toBeLessThanOrEqual(1)
        for (const panel of await page.locator('.contractors-grid > *').all()) {
          expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth), `panel at ${width}`).toBeLessThanOrEqual(1)
        }
        for (const action of await page.locator('.contractors-actions').all()) {
          await expect(action).toBeInViewport({ ratio: 0.99 })
        }
      }
    }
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
