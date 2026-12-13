import { test, expect, type Page } from '@playwright/test'

// The Messages page: desktop columns from 768px up, the phone list and detail screens below. Fixed clock: Dec 11, 2026.
const NOW = new Date('2026-12-11T10:00:00')

const item = (id: string, outreach_on: string, extra: Record<string, unknown> = {}) => ({
  item_id: id, property_id: `p-${id}`, address: '4127 Bayshore Blvd, Tampa, FL', homeowner: 'Jane Cooper', outreach_on,
  kind: 'check_in', title: 'Relationship Check-In', trigger: null, priority: 6, reason: null, overdue: false, new: false, ...extra,
})

const ITEMS = {
  m1: item('m1', '2026-12-10', {
    homeowner: 'Marcus Reed', address: '88 Palm Ave, Clearwater, FL', kind: 'system_alert', title: 'HVAC Unit 2 — budget planning', priority: 2,
    reason: 'HVAC Unit 2 is 12 years old. A budget conversation now avoids an emergency replacement next summer.',
    verification: { state: 'needs_verification', basis: 'unverified', label: 'Permit check unavailable', verification_id: null, check_status: 'unavailable' },
  }),
  m2: item('m2', '2026-12-11', {
    homeowner: 'Priya Shah', address: '12 Harbor Way, St. Petersburg, FL', kind: 'system_alert', title: 'Water heater window', priority: 3,
    reason: 'The water heater turns 11 this month, close to the typical 12-year life of a tank unit.',
  }),
  m3: item('m3', '2026-12-14', {
    homeowner: 'Jane Cooper', kind: 'anniversary', title: '3-year home anniversary', reason: 'Jane closed on 4127 Bayshore Blvd three years ago this week.',
  }),
  m4: item('m4', '2026-12-16', {
    homeowner: 'Tom Alvarez', address: '501 Gulf Blvd, Indian Rocks Beach, FL', title: 'Live jazz', reason: 'Tom loves jazz; there is a free show near him on Saturday.',
  }),
  m5: item('m5', '2026-12-28', { homeowner: 'Lena Park', address: '7 Coral Ct, Largo, FL', title: 'Relationship Check-In', reason: 'Six months since the last check-in.' }),
}

const MONTH = {
  month: '2026-12', pending_update_count: 5, overdue_update_count: 0, new_update_count: 0, property_count: 5, properties: [],
  overdue_items: [], items: Object.values(ITEMS),
}

const DRAFTS: Record<string, string> = {
  m1: "Hi Marcus, hope the family is well! Your HVAC Unit 2 is about 12 years old now. Most units start to need replacing around 15, so it's a good time to set a little aside each month. Happy to share what a new unit typically costs in Clearwater.",
  m2: "Hi Priya! Quick one: your water heater is about 11 years old, close to the usual 12-year life for a tank. Would you like a few well-reviewed plumbers in case you want it checked?",
  m3: 'Happy 3-year home anniversary, Jane! Three years at Bayshore Blvd already. I made you a little card to celebrate. Hope the house is still treating you well!',
  m4: 'Hi Tom! Saw there is a free live jazz night at Ruth Eckerd Hall this Saturday and thought of you. Enjoy it if you go!',
  m5: 'Hi Lena, just checking in. How is everything with the house?',
}

const card = (id: keyof typeof ITEMS, extra: Record<string, unknown> = {}) => {
  const i = ITEMS[id] as Record<string, unknown>
  return {
    item_id: id, property_id: i.property_id, address: i.address, homeowner: i.homeowner, month: '2026-12', outreach_on: i.outreach_on,
    kind: i.kind, title: i.title, trigger: null, priority: i.priority, reason: i.reason, withdrawn: false,
    draft: { status: 'ready', text: DRAFTS[id], rendered_at: '2026-12-01T12:00:00Z' },
    recommendations_available: id === 'm2', anniversary_year: id === 'm3' ? 3 : null, contact: null,
    verification: i.verification ?? null, review: null, ...extra,
  }
}

const sent = (id: string, homeowner: string, title: string, contacted_on: string, kind = 'check_in') => ({
  item_id: id, property_id: `p-${id}`, address: '220 Bay Dr, Tampa, FL', homeowner, title, kind, outreach_on: contacted_on, month: '2026-12', contacted_on, recorded_at: `${contacted_on}T15:00:00Z`,
})
const CONTACTED = { count: 3, items: [
  sent('c1', 'Ava Brooks', 'Roof check before storm season', '2026-12-09', 'system_alert'),
  sent('c2', 'Noah Kim', 'Relationship Check-In', '2026-12-04'),
  sent('c3', 'Olivia Grant', 'Home value update', '2026-12-02', 'home_value'),
] }

const REQUIRING = [
  { property_id: 'p-m1', property_name: 'Reed', address: '88 Palm Ave', location: 'Clearwater, FL', client_name: 'Marcus Reed', flagged_systems: [
    { system_id: 's1', system_type: 'hvac', name: 'HVAC Unit 2', alert_tier: 'Tier 1', current_age: 12.2, lifespan_min: 15, percentage_used: 81, action_label: 'Plan replacement', timeframe: 'Within 3 years' },
    { system_id: 's2', system_type: 'water_heater', name: null, alert_tier: 'Tier 2', current_age: 13.1, lifespan_min: 12, percentage_used: 109, action_label: 'Past expected lifespan', timeframe: 'Overdue' },
  ] },
]

const RECOMMENDATIONS = {
  item_id: 'm2', available: true, trade: 'water heater contractor', copy_text: 'Bay Plumbing (4.9★) (727) 555-0142\nSunCoast Water Heaters (4.8★) (727) 555-0199',
  contractors: [
    { name: 'Bay Plumbing & Water Heaters', rating: 4.9, phone: '(727) 555-0142', address: 'St. Petersburg, FL', website: 'https://bayplumbing.example' },
    { name: 'SunCoast Water Heaters', rating: 4.8, phone: '(727) 555-0199', address: 'Clearwater, FL', website: 'https://suncoastwh.example' },
    { name: 'Gulf Breeze Plumbing', rating: 4.7, phone: '(727) 555-0123', address: 'Largo, FL', website: null },
  ],
}

const CARD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FDE7CF"/><stop offset="1" stop-color="#F6B26B"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#g)"/><text x="400" y="270" font-family="Georgia" font-size="56" text-anchor="middle" fill="#7A3B00">Happy 3 years, Jane!</text>
<text x="400" y="340" font-family="Georgia" font-size="28" text-anchor="middle" fill="#7A3B00">4127 Bayshore Blvd</text></svg>`

interface Mocks { calls: string[]; fail?: Record<string, number> }

async function signIn(page: Page, theme: 'light' | 'dark', origin: string, mocks: Mocks = { calls: [] }) {
  await page.clock.setFixedTime(NOW)
  await page.addInitScript(t => {
    localStorage.setItem('userId', 'test-agent'); localStorage.setItem('authToken', 'test-token')
    localStorage.setItem('userName', 'David Citro'); localStorage.setItem('theme', t)
    document.addEventListener('DOMContentLoaded', () => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap'
      document.head.appendChild(link)
      // The Next.js dev-tools badge (development only) would sit over the screenshots.
      const style = document.createElement('style')
      style.textContent = 'nextjs-portal { display: none !important; }'
      document.head.appendChild(style)
    })
  }, theme)
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
    if (url.pathname === '/mock/anniversary-card.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: CARD_SVG })
    if (!url.pathname.startsWith('/api/') || fonts) return url.origin === origin || fonts ? route.continue() : route.abort()
    const method = route.request().method()
    mocks.calls.push(`${method} ${url.pathname}`)
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const failure = mocks.fail?.[url.pathname]
    if (failure) return send({ detail: 'Server error' }, failure)
    const itemMatch = url.pathname.match(/^\/api\/outreach\/items\/(m\d)(\/\w+)?$/)
    if (itemMatch) {
      const [, id, action] = itemMatch as [string, keyof typeof ITEMS, string | undefined]
      if (!action) return send(card(id))
      if (action === '/copy') return send({ item_id: id, text: DRAFTS[id], draft_rendered_at: '2026-12-01T12:00:00Z' })
      if (action === '/complete') return send({ item_id: id, contact_event_id: 'e1', contacted_on: '2026-12-11', recorded_at: '2026-12-11T15:00:00Z', already_recorded: false })
      if (action === '/recommendations') return send(RECOMMENDATIONS)
    }
    const sentMatch = url.pathname.match(/^\/api\/outreach\/items\/(c\d)$/)
    if (sentMatch) {
      const s = CONTACTED.items.find(c => c.item_id === sentMatch[1])!
      return send({ ...s, trigger: null, priority: 3, reason: null, withdrawn: false, recommendations_available: false, anniversary_year: null,
        draft: { status: 'ready', text: `Hi ${s.homeowner.split(' ')[0]}, quick note about your home. Let me know if you have any questions!`, rendered_at: '2026-12-01T12:00:00Z' },
        contact: { contacted_on: s.contacted_on, recorded_at: s.recorded_at } })
    }
    if (url.pathname === '/api/property/touchpoints/m3/anniversary-card') return send({ message_id: 'm3', eligible: true, milestone_year: 3, card_url: `${origin}/mock/anniversary-card.svg` })
    switch (url.pathname) {
      case '/api/auth/user/me': return send({ id: 'test-agent', first_name: 'David', last_name: 'Citro', sms_consent: true, capabilities: { paid: true, reason: null, features: { property_valuation: { allowed: true, reason: null, next_boundary: null }, permit_verification: { allowed: true, reason: null, next_boundary: null } } } })
      case '/api/billing/status': return send({ user_id: 'test-agent', funding_source: 'individual', has_subscription: true, plan: 'core', plan_name: 'Core Plan', property_limit: 25, total_properties: 18, monthly_cost: 49, suspended_message_count: 0, subscription: null, capabilities: {} })
      case '/api/brokerages/me': return send({ membership: null })
      case '/api/property/requiring-action': return send(REQUIRING)
      case '/api/outreach': return send(url.searchParams.get('month') === '2027-01' ? { ...MONTH, month: '2027-01', items: [], overdue_items: [] } : MONTH)
      case '/api/outreach/contacted': return send(CONTACTED)
      default: return send({ detail: 'Not mocked' }, 404)
    }
  })
}

const windowDoesNotScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)
const noSidewaysScroll = (page: Page) => page.evaluate(() => {
  const main = document.querySelector('main')!
  return document.documentElement.scrollWidth <= window.innerWidth && main.scrollWidth <= main.clientWidth
})
/** Desktop: only the columns scroll; neither the window nor <main> may (nothing may poke out below them). */
const onlyColumnsScroll = (page: Page) => page.evaluate(() => {
  const main = document.querySelector('main')!
  return document.documentElement.scrollHeight <= window.innerHeight && main.scrollHeight <= main.clientHeight
})
const settle = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready
  await Promise.all([...document.images].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r })))
})

for (const theme of ['light', 'dark'] as const) {
  for (const width of [1440, 1024]) {
    test(`desktop messages at ${width} (${theme})`, async ({ page, baseURL }, testInfo) => {
      await signIn(page, theme, new URL(baseURL!).origin)
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/messages')

      // Upcoming, the overdue message selected.
      const tabs = page.getByRole('tablist', { name: 'Messages view' })
      await expect(tabs.getByRole('tab', { name: /Upcoming/ })).toHaveAttribute('aria-selected', 'true')
      await expect(tabs.getByRole('tab', { name: /Upcoming/ })).toContainText('4 due')
      const queue = page.getByRole('tabpanel')
      await expect(queue.getByRole('heading', { name: 'Overdue · 1' })).toBeVisible()
      await expect(queue.locator('a[aria-current="true"]')).toContainText('Marcus Reed')
      await expect(queue.getByRole('button', { name: 'Show 1 more scheduled' })).toBeVisible()
      const message = page.getByRole('region', { name: 'Selected message' })
      await expect(message.getByRole('heading', { name: 'HVAC Unit 2 — budget planning' })).toBeVisible()
      await expect(message.getByText('Overdue · due Thu, Dec 10')).toBeVisible()
      await expect(message.getByText('Permit check unavailable')).toBeVisible()
      await expect(message.getByLabel('Message to Marcus — edit before sending')).toHaveValue(DRAFTS.m1)
      await expect(page.getByRole('button', { name: 'Copy & mark contacted' })).toBeVisible()
      await expect(page.getByRole('button', { name: /Next: Priya Shah · Dec 11/ })).toBeVisible()
      if (width === 1440) await expect(page.getByRole('complementary', { name: 'Client' }).getByText('12.2 yrs')).toBeVisible()
      else await expect(message.getByText('12.2 yrs')).toBeVisible()
      expect(await onlyColumnsScroll(page)).toBe(true)
      await settle(page)
      await page.screenshot({ path: testInfo.outputPath(`desktop-${width}-${theme}-upcoming.png`) })

      // J moves to the two-step water heater message; step 2 opens on "Priya said yes".
      await page.keyboard.press('j')
      await expect(page).toHaveURL(/id=m2/)
      await expect(message.getByText('Send first')).toBeVisible()
      await expect(message.getByText('Send only if Priya says yes')).toBeVisible()
      const yes = message.getByRole('switch', { name: 'Priya said yes' })
      await expect(yes).toHaveAttribute('aria-checked', 'false')
      await yes.click()
      await expect(yes).toHaveAttribute('aria-checked', 'true')
      await expect(message.getByRole('link', { name: 'Call Bay Plumbing & Water Heaters' })).toHaveAttribute('href', 'tel:7275550142')
      expect(await onlyColumnsScroll(page), 'only the columns scroll with contractors open').toBe(true)
      await message.getByRole('button', { name: 'Copy contractors' }).scrollIntoViewIfNeeded()
      await expect(message.getByRole('button', { name: 'Copy contractors' })).toBeVisible()
      await settle(page)
      await page.screenshot({ path: testInfo.outputPath(`desktop-${width}-${theme}-two-step.png`) })

      // By client: the client's messages stacked; still only the columns scroll.
      await tabs.getByRole('tab', { name: 'By client' }).click()
      await expect(page.getByRole('region', { name: 'Selected message' }).getByRole('heading', { level: 2, name: /Marcus Reed/ })).toBeVisible()
      await page.getByRole('tabpanel').getByRole('link', { name: /Priya Shah/ }).click()
      await page.getByRole('region', { name: 'Selected message' }).getByRole('switch', { name: 'Priya said yes' }).click()
      await expect(page.getByRole('region', { name: 'Selected message' }).getByRole('button', { name: 'Copy contractors' })).toBeVisible()
      expect(await onlyColumnsScroll(page), 'only the columns scroll in By client').toBe(true)

      // Sent: newest first, read-only, Copy again and the helpful thumbs-up.
      await tabs.getByRole('tab', { name: 'Sent' }).click()
      await expect(tabs.getByRole('tab', { name: 'Sent' })).toHaveAttribute('aria-selected', 'true')
      await expect(queue.locator('a[aria-current="true"]')).toContainText('Ava Brooks')
      const sentPanel = page.getByRole('region', { name: 'Sent message' })
      await expect(sentPanel.getByRole('heading', { name: 'Roof check before storm season' })).toBeVisible()
      await expect(sentPanel.getByRole('button', { name: 'Copy again' })).toBeVisible()
      await sentPanel.getByRole('button', { name: 'Helpful' }).click()
      await expect(sentPanel.getByRole('button', { name: 'Helpful' })).toHaveAttribute('aria-pressed', 'true')
      await settle(page)
      await page.screenshot({ path: testInfo.outputPath(`desktop-${width}-${theme}-sent.png`) })
    })
  }
}

test('copy & mark contacted moves the message to Sent, with Undo, then records it', async ({ page, baseURL, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const mocks: Mocks = { calls: [] }
  await signIn(page, 'light', new URL(baseURL!).origin, mocks)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/messages')
  const queue = page.getByRole('tabpanel')
  await expect(queue.locator('a[aria-current="true"]')).toContainText('Marcus Reed')

  // Edits are copied, and kept while moving between messages.
  const editor = page.getByLabel('Message to Marcus — edit before sending')
  await editor.fill(`${DRAFTS.m1} Talk soon!`)
  await page.getByRole('button', { name: /Next: Priya Shah/ }).click()
  await expect(page).toHaveURL(/id=m2/)
  await queue.getByRole('link', { name: /Marcus Reed/ }).click()
  await expect(editor).toHaveValue(`${DRAFTS.m1} Talk soon!`)

  await page.getByRole('button', { name: 'Copy & mark contacted' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Message copied · Marcus marked sent' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${DRAFTS.m1} Talk soon!`)
  await expect(page).toHaveURL(/id=m2/)
  await expect(queue.getByRole('link', { name: /Marcus Reed/ })).toHaveCount(0)

  // Undo brings it back before anything is recorded.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(queue.getByRole('link', { name: /Marcus Reed/ })).toBeVisible()
  await expect(page).toHaveURL(/id=m1/)
  expect(mocks.calls.filter(c => c.endsWith('/complete'))).toEqual([])

  // C copies; marking again records it once the 5-second Undo closes.
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('c')
  await expect(page.getByRole('status').filter({ hasText: 'Message copied' }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Copy & mark contacted' }).click()
  await expect.poll(() => mocks.calls.filter(c => c.endsWith('/complete')), { timeout: 9000 }).toEqual(['POST /api/outreach/items/m1/complete'])
  await page.getByRole('tab', { name: 'Sent' }).click()
  await expect(queue.getByRole('link', { name: /Marcus Reed/ })).toBeVisible()
})

test('a failed list or message shows its own error and retries', async ({ page, baseURL }) => {
  const mocks: Mocks = { calls: [], fail: { '/api/outreach': 500, '/api/outreach/items/m1': 500 } }
  await signIn(page, 'light', new URL(baseURL!).origin, mocks)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/messages?month=2026-12&id=m1')
  await expect(page.getByRole('tabpanel').getByRole('alert')).toContainText("Couldn't load this.")
  await expect(page.getByRole('region', { name: 'Selected message' }).getByRole('alert')).toBeVisible()
  mocks.fail = {}
  await page.getByRole('tabpanel').getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('tabpanel').getByRole('link', { name: /Marcus Reed/ })).toBeVisible()
  await page.getByRole('region', { name: 'Selected message' }).getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('heading', { name: 'HVAC Unit 2 — budget planning' })).toBeVisible()
})

for (const theme of ['light', 'dark'] as const) {
  test(`phone messages (${theme})`, async ({ page, baseURL }, testInfo) => {
    await signIn(page, theme, new URL(baseURL!).origin)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/messages')

    const tabBar = page.getByRole('navigation', { name: 'Main' })
    await expect(tabBar.getByRole('link', { name: 'Messages, 5 unsent' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { name: 'Messages', exact: true, level: 2 })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Upcoming' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByText('3 of 8 sent')).toBeVisible()
    const first = page.getByRole('article', { name: /Marcus Reed/ })
    await expect(first.getByText(String(ITEMS.m1.reason))).toBeVisible()
    await expect(first.getByText(DRAFTS.m1)).toBeVisible()
    await expect(first.getByRole('button', { name: 'Copy message' })).toBeVisible()
    await expect(first.getByRole('button', { name: 'Mark sent' })).toBeVisible()
    for (const w of [360, 390, 430]) {
      await page.setViewportSize({ width: w, height: 844 })
      expect(await noSidewaysScroll(page), `no sideways scroll at ${w}`).toBe(true)
      expect(await windowDoesNotScroll(page), `window doesn't scroll at ${w}`).toBe(true)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('article', { name: /Jane Cooper/ }).scrollIntoViewIfNeeded()
    await expect(page.getByRole('article', { name: /Jane Cooper/ }).getByText('Anniversary card ready')).toBeVisible()
    await page.locator('main').evaluate(main => main.scrollTo(0, 0))
    await settle(page)
    await page.screenshot({ path: testInfo.outputPath(`phone-390-${theme}-list.png`) })

    // The two-step message on its own screen: no tab bar, step 2 opens on "Priya said yes".
    await page.getByRole('article', { name: /Priya Shah/ }).getByRole('link').first().click()
    await expect(page).toHaveURL(/id=m2/)
    await expect(tabBar).toHaveCount(0)
    await expect(page.getByText('2 of 5')).toBeVisible()
    await page.getByRole('switch', { name: 'Priya said yes' }).click()
    await expect(page.getByRole('link', { name: 'Call SunCoast Water Heaters' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mark sent' })).toBeVisible()
    expect(await windowDoesNotScroll(page)).toBe(true)
    expect(await noSidewaysScroll(page)).toBe(true)
    await settle(page)
    await page.screenshot({ path: testInfo.outputPath(`phone-390-${theme}-two-step.png`) })

    // Back, then the anniversary screen.
    await page.getByRole('button', { name: 'Messages' }).click()
    await expect(page).not.toHaveURL(/id=/)
    await page.getByRole('article', { name: /Jane Cooper/ }).getByRole('link').first().click()
    await expect(page.getByRole('img', { name: '3-year home anniversary card for Jane Cooper' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Apple Calendar/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Google Calendar/ })).toHaveAttribute('href', /dates=20261214%2F20261215/)
    await expect(page.getByRole('button', { name: 'Copy message + card' })).toBeVisible()
    await settle(page)
    await page.screenshot({ path: testInfo.outputPath(`phone-390-${theme}-anniversary.png`) })
  })
}


test('a property message link filters the client queue and can show all clients', async ({ page, baseURL }) => {
  await signIn(page, 'light', new URL(baseURL!).origin)
  await page.setViewportSize({width:1440,height:900})
  await page.goto('/messages?view=client&property=p-m1&client=p-m1')
  await expect(page.getByText('Messages for this client', {exact:true})).toBeVisible()
  const queue = page.getByRole('tabpanel')
  await expect(queue.getByText('Marcus Reed', {exact:true})).toBeVisible()
  await expect(queue.getByText('Priya Shah', {exact:true})).toHaveCount(0)
  await page.getByRole('link', {name:'Show all clients'}).click()
  await expect(queue.getByText('Priya Shah', {exact:true})).toBeVisible()
})
