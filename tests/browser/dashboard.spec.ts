import { test, expect, type Page } from '@playwright/test'

// The redesigned dashboard: desktop cards from 768px up, the phone shell below. Fixed clock: Dec 11, 2026.
const NOW = new Date('2026-12-11T10:00:00')

const outreachItem = (id: string, outreach_on: string, extra: Record<string, unknown> = {}) => ({
  item_id: id, property_id: `p-${id}`, address: '4127 Bayshore Blvd, Tampa, FL', homeowner: 'Jane Cooper', outreach_on,
  kind: 'check_in', title: 'Relationship Check-In', trigger: null, priority: 6, reason: null, overdue: false, new: false, ...extra,
})

const MONTH = {
  month: '2026-12', pending_update_count: 5, overdue_update_count: 1, new_update_count: 0, property_count: 5, properties: [],
  overdue_items: [
    outreachItem('m1', '2026-11-28', { homeowner: 'Marcus Reed', address: '88 Palm Ave, Clearwater, FL', kind: 'system_alert', title: 'HVAC Unit 2', reason: 'budget planning before summer', priority: 1, overdue: true }),
  ],
  items: [
    // Earlier this month and still unsent: late, though the API only flags carry-over as overdue.
    outreachItem('m0', '2026-12-02', { homeowner: 'Dana Lee', address: '9 Oak St, Dunedin, FL', reason: 'closing anniversary' }),
    outreachItem('m2', '2026-12-11', { homeowner: 'Priya Shah', address: '12 Harbor Way, St. Petersburg, FL', kind: 'system_alert', title: 'Water heater', reason: 'nearing end of life', priority: 3 }),
    outreachItem('m3', '2026-12-14', { homeowner: 'Jane Cooper', title: 'Relationship Check-In', reason: 'one year in the home' }),
    outreachItem('m4', '2026-12-16', { homeowner: 'Tom Alvarez', address: '501 Gulf Blvd, Indian Rocks Beach, FL', kind: 'home_value', title: 'Home value update', reason: 'up 9% since purchase' }),
    outreachItem('m5', '2026-12-30', { homeowner: 'Later Person' }),
  ],
}

const sys = (id: string, name: string | null, system_type: string, tier: string, pct: number, action_label: string, timeframe: string) =>
  ({ system_id: id, system_type, name, alert_tier: tier, current_age: 15, lifespan_min: 12, percentage_used: pct, action_label, timeframe })

const REQUIRING = [
  { property_id: 'pa', property_name: 'Reed', address: '88 Palm Ave', location: 'Clearwater, FL', client_name: 'Marcus Reed', flagged_systems: [sys('s1', 'HVAC Unit 2', 'hvac', 'Tier 2', 120, 'Nearing end of life', 'Overdue — replace now'), sys('s2', null, 'water_heater', 'Tier 1', 85, 'Plan replacement', 'Within 12 months')] },
  { property_id: 'pb', property_name: 'Shah', address: '12 Harbor Way', location: 'St. Petersburg, FL', client_name: 'Priya Shah', flagged_systems: [sys('s3', null, 'roof_shingle', 'Tier 2', 105, 'Past expected lifespan', 'Overdue — replace now')] },
  { property_id: 'pc', property_name: 'Alvarez', address: '501 Gulf Blvd', location: 'Indian Rocks Beach, FL', client_name: 'Tom Alvarez', flagged_systems: [sys('s4', null, 'electrical', 'Tier 1', 82, 'Inspect panel', 'Within 6 months'), sys('s5', null, 'plumbing', 'Tier 1', 80, 'Inspect supply lines', 'Within 12 months')] },
]

const OPPORTUNITIES = {
  total_opportunities: 3,
  properties: [
    { property_id: 'o1', property_name: 'Cooper', address: '4127 Bayshore Blvd', location: 'Tampa, FL', client_name: 'Jane Cooper', current_price: 610000, last_sale_price: 560000, last_sale_date: '2021-03-14', appreciation_amount: 50000, appreciation_percentage: 8.9, formatted_gain: '$50K' },
    { property_id: 'o2', property_name: 'Alvarez', address: '501 Gulf Blvd', location: 'Indian Rocks Beach, FL', client_name: 'Tom Alvarez', current_price: 428200, last_sale_price: 400000, last_sale_date: '2022-08-01', appreciation_amount: 28200, appreciation_percentage: 7.05, formatted_gain: '$28.2K' },
  ],
}

const ALERTS = [
  { message_id: 'a1', property_id: 'pa', property_address: '88 Palm Ave', client_name: 'Marcus Reed', alert_type: 'HVAC replacement', priority: 1, scheduled_for: '2026-12-09T15:00:00Z', status: 'sent', trigger: 'Unit past expected lifespan' },
  { message_id: 'a2', property_id: 'pb', property_address: '12 Harbor Way', client_name: 'Priya Shah', alert_type: 'Roof check', priority: 2, scheduled_for: '2026-12-04T15:00:00Z', status: 'sent', trigger: 'Hurricane season prep' },
  { message_id: 'a3', property_id: 'pc', property_address: '501 Gulf Blvd', client_name: 'Tom Alvarez', alert_type: 'Anniversary', priority: 3, scheduled_for: '2026-11-30T15:00:00Z', status: 'completed', trigger: 'One year in the home' },
  { message_id: 'a4', property_id: 'pc', property_address: '501 Gulf Blvd', client_name: 'Tom Alvarez', alert_type: 'Check-in', priority: 3, scheduled_for: '2026-10-30T15:00:00Z', status: 'completed', trigger: 'Quarterly check-in' },
]

async function signIn(page: Page, theme: 'light' | 'dark', origin: string, overrides: Record<string, () => unknown> = {}) {
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(t => {
    localStorage.setItem('userId', 'test-agent'); localStorage.setItem('authToken', 'test-token')
    localStorage.setItem('userName', 'David Citro'); localStorage.setItem('theme', t)
    // globals.css @imports Manrope; a webpack dev build can place those imports after other rules, where
    // browsers ignore them. Load the same stylesheet directly so screenshots use the real font.
    document.addEventListener('DOMContentLoaded', () => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap'
      document.head.appendChild(link)
    })
  }, theme)
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    // The app, plus the web fonts it loads (Manrope); everything else outside the app is blocked.
    const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
    if (!url.pathname.startsWith('/api/') || fonts) return url.origin === origin || fonts ? route.continue() : route.abort()
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const override = overrides[url.pathname]
    if (override) { const result = override() as { status?: number; body?: unknown } | undefined; return send(result?.body ?? {}, result?.status ?? 500) }
    switch (url.pathname) {
      case '/api/auth/user/me': return send({ id: 'test-agent', first_name: 'David', last_name: 'Citro', sms_consent: true, capabilities: { paid: true, reason: null, features: { property_valuation: { allowed: true, reason: null, next_boundary: null }, permit_verification: { allowed: true, reason: null, next_boundary: null } } } })
      case '/api/billing/status': return send({ user_id: 'test-agent', funding_source: 'individual', has_subscription: true, plan: 'core', plan_name: 'Core Plan', property_limit: 25, total_properties: 18, monthly_cost: 49, suspended_message_count: 0, subscription: null, capabilities: {} })
      case '/api/brokerages/me': return send({ membership: null })
      case '/api/property/bulk-upload/quota': return send({ current_count: 18, max_allowed: 25, remaining: 7, can_bulk_upload: true, billing_lock: null })
      case '/api/property/upcoming-touchpoints': return send({ count: 42, days: 180, touchpoints: [] })
      case '/api/property/requiring-action': return send(REQUIRING)
      case '/api/property/scheduled-alerts': return send(ALERTS)
      case '/api/property/opportunities': return send(OPPORTUNITIES)
      case '/api/outreach': return send(url.searchParams.get('month') === '2027-01' ? { ...MONTH, month: '2027-01', items: [], overdue_items: [] } : MONTH)
      case '/api/outreach/contacted': return send({ count: 3, items: [
        { item_id: 'c1', property_id: 'x', address: 'x', homeowner: 'x', title: 'x', kind: 'check_in', outreach_on: '2026-12-08', month: '2026-12', contacted_on: '2026-12-09', recorded_at: '2026-12-09T12:00:00Z' },
        { item_id: 'c2', property_id: 'x', address: 'x', homeowner: 'x', title: 'x', kind: 'check_in', outreach_on: '2026-12-10', month: '2026-12', contacted_on: '2026-12-10', recorded_at: '2026-12-10T12:00:00Z' },
        { item_id: 'c3', property_id: 'x', address: 'x', homeowner: 'x', title: 'x', kind: 'check_in', outreach_on: '2026-11-10', month: '2026-11', contacted_on: '2026-11-12', recorded_at: '2026-11-12T12:00:00Z' },
      ] })
      case '/api/property/my-properties': return send([{ property_id: 'pa', property_name: 'Reed', address: '88 Palm Ave', location: 'Clearwater, FL', client_name: 'Marcus Reed', user_id: 'test-agent', zip_code: null, inspection_date: null, negotiated_wins: null, city: null, state: null }])
      default: return send({ detail: 'Not mocked' }, 404)
    }
  })
}

/** Only <main> scrolls, so a full-page shot is taken with the window as tall as the content. */
async function fullShot(page: Page, width: number, path: string) {
  const extra = await page.evaluate(() => {
    const main = document.querySelector('main')!
    return main.scrollHeight - main.clientHeight
  })
  const { height } = page.viewportSize()!
  await page.setViewportSize({ width, height: height + Math.max(0, extra) })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path })
  await page.setViewportSize({ width, height })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => {
  const main = document.querySelector('main')!
  return document.documentElement.scrollWidth <= window.innerWidth && main.scrollWidth <= main.clientWidth
})

/**
 * Only <main> scrolls: the window never does. (Visually hidden labels are absolutely positioned; if
 * <main> weren't their containing block, the ones far down the page would stretch the window.)
 */
const windowDoesNotScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)

for (const theme of ['light', 'dark'] as const) {
  test(`desktop dashboard (${theme})`, async ({ page, baseURL }, testInfo) => {
    await signIn(page, theme, new URL(baseURL!).origin)
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto('/dashboard')

    await expect(page.getByRole('heading', { level: 2, name: '5 messages to send · 2 overdue' })).toBeVisible()
    const rows = page.getByRole('list', { name: 'Messages to send this week' }).first().getByRole('listitem')
    await expect(rows).toHaveCount(5)
    await expect(rows.first()).toContainText('Marcus Reed')
    await expect(rows.first()).toContainText('Overdue · 13 days')
    await expect(rows.first()).toContainText('System alert · Critical')
    await expect(rows.first().getByRole('link', { name: 'Open message for Marcus Reed' })).toHaveAttribute('href', '/messages?month=2026-12&id=m1')
    await expect(page.getByRole('img', { name: 'November 28, overdue' })).toBeVisible()
    await expect(rows.nth(1)).toContainText('Overdue · 9 days')
    await expect(rows.nth(2)).toContainText('Today')
    await expect(rows.nth(3)).toContainText('In 3 days')
    // Two marked contacted in the last seven days: 2 of 7.
    await expect(page.getByRole('progressbar', { name: 'Messages sent this week' }).first()).toHaveAttribute('aria-valuenow', '2')
    await expect(page.getByText('2 of 7').first()).toBeVisible()

    await expect(page.getByRole('link', { name: /Upcoming touchpoints/ })).toContainText('42')
    await expect(page.getByRole('link', { name: /Needs attention Systems overdue/ })).toContainText('5')
    await expect(page.getByRole('link', { name: /Top appreciating/ }).first()).toContainText('+$78.2K')
    await expect(page.getByText('7 slots left on Core Plan')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Message client about 88 Palm Ave' }).first()).toHaveAttribute('href', '/messages?property=pa')
    await expect(page.getByText('Share update')).toHaveCount(0)
    const helpful = page.getByRole('button', { name: 'Helpful' }).first()
    await expect(helpful).toHaveAttribute('aria-pressed', 'false')
    await helpful.click()
    await expect(helpful).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: 'Upgrade Plan' })).toBeVisible()

    for (const width of [1440, 1100, 1024]) {
      await page.setViewportSize({ width, height: 1000 })
      expect(await noSidewaysScroll(page), `no sideways scroll at ${width}`).toBe(true)
      expect(await windowDoesNotScroll(page), `window doesn't scroll at ${width}`).toBe(true)
      if (width !== 1024) await fullShot(page, width, testInfo.outputPath(`desktop-${width}-${theme}.png`))
    }
  })

  test(`phone dashboard (${theme})`, async ({ page, baseURL }, testInfo) => {
    await signIn(page, theme, new URL(baseURL!).origin)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/dashboard')

    await expect(page.getByText('Welcome back, David', { exact: true })).toBeVisible()
    const tabs = page.getByRole('navigation', { name: 'Main' })
    await expect(tabs.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    await expect(tabs.getByRole('link', { name: 'Messages, 5 unsent' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Start with Marcus' })).toHaveAttribute('href', '/messages?month=2026-12&id=m1')
    await expect(page.getByRole('link', { name: 'View all 3' })).toBeVisible()
    await expect(page.getByText('Recently sent alerts')).toBeHidden()
    await expect(page.getByRole('button', { name: 'Search clients' })).toBeVisible()

    for (const width of [360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await noSidewaysScroll(page), `no sideways scroll at ${width}`).toBe(true)
      expect(await windowDoesNotScroll(page), `window doesn't scroll at ${width}`).toBe(true)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: testInfo.outputPath(`phone-390-${theme}.png`) })

    // Scrolled to the bottom, the last card ends above the tab bar.
    await page.locator('main').evaluate(main => main.scrollTo(0, main.scrollHeight))
    const lastCard = page.getByRole('region', { name: 'Top appreciating' }).last()
    const card = (await lastCard.boundingBox())!
    const bar = (await tabs.boundingBox())!
    expect(card.y + card.height).toBeLessThanOrEqual(bar.y)
    await page.screenshot({ path: testInfo.outputPath(`phone-390-${theme}-bottom.png`) })
    await fullShot(page, 390, testInfo.outputPath(`phone-390-${theme}-full.png`))
  })
}

test('each card fails and retries on its own', async ({ page, baseURL }) => {
  let failRequiring = true
  await signIn(page, 'light', new URL(baseURL!).origin, {
    '/api/property/requiring-action': () => failRequiring ? { status: 500, body: { detail: 'boom' } } : { status: 200, body: REQUIRING },
  })
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/dashboard')
  const card = page.getByRole('region', { name: 'Needs attention' })
  await expect(card.getByText("Couldn't load this.")).toBeVisible()
  // The other cards still render.
  await expect(page.getByRole('heading', { name: /messages to send/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Recently sent alerts', exact: true })).toContainText('88 Palm Ave')
  failRequiring = false
  await card.getByRole('button', { name: 'Retry' }).click()
  await expect(card.getByText('88 Palm Ave').first()).toBeVisible()
})

test('profile on phones reaches Shield, Contractors and Upgrade Plan', async ({ page, baseURL }) => {
  await signIn(page, 'light', new URL(baseURL!).origin)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/profile')
  const more = page.getByRole('region', { name: 'More' })
  await expect(more.getByRole('link', { name: /Shield/ })).toHaveAttribute('href', '/shield')
  await expect(more.getByRole('button', { name: /Contractors/ })).toBeVisible()
  await expect(more.getByRole('button', { name: /Upgrade Plan/ })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Profile' })).toHaveAttribute('aria-current', 'page')
})

test('dashboard hydrates before applying the stored name and local date', async ({ page, baseURL }) => {
  const hydrationErrors: string[] = []
  const recordHydrationError = (message: string) => {
    if (/hydration|server rendered/i.test(message)) hydrationErrors.push(message)
  }
  page.on('pageerror', error => recordHydrationError(error.message))
  page.on('console', message => {
    if (message.type() === 'error') recordHydrationError(message.text())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, 'light', new URL(baseURL!).origin, {
    '/api/auth/user/me': () => ({ status: 503 }),
  })
  await page.goto('/dashboard')
  const greeting = page.getByRole('main').getByText('Welcome back, David', { exact: true })
  await expect(greeting).toBeVisible()
  await expect(page.getByRole('main').getByText('Friday, December 11', { exact: true })).toBeVisible()
  expect(hydrationErrors).toEqual([])
})
