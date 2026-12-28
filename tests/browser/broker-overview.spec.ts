import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, options: { active?: boolean; pending?: boolean; membershipStatus?: number; failure?: boolean; delayed?: boolean } = {}) {
  const state = { failure: options.failure ?? false, writes: [] as string[] }
  await page.addInitScript(() => {
    localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userId', 'broker'); localStorage.setItem('theme', 'light')
    document.addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = 'nextjs-portal { display: none !important }'; document.head.append(style) })
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (route.request().method() !== 'GET') state.writes.push(path)
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (path === '/api/auth/user/me') return send({ user_id: 'broker', first_name: 'Alex', last_name: 'Morgan', role: 'broker', sms_consent: false })
    if (path === '/api/billing/status') return send({ has_subscription: false, capabilities: {} })
    if (path === '/api/brokerages/me') return send({ membership: { brokerage_id: 'firm', name: 'Pinnacle Properties', role: 'broker', can_manage: true, agent_seat: false, property_limit: 0 } }, options.membershipStatus ?? 200)
    if (options.delayed) await new Promise(resolve => setTimeout(resolve, 1500))
    if (path.endsWith('/overview')) return send({ name: 'Pinnacle Properties', seat_limit: 12, seats_reserved: 5, property_limit: 175, allocated_properties: 60, active_properties: 48, stored_properties: 8, pending_properties: 4, billing_policy: 'brokerage_funded', clients: 41, active_agents: 4, pending_invitations: 1, due_count: 9, overdue_count: 2,
      check_ins: [{ property_id: 'home', address: '12 Oak Street', client_name: 'Dana Smith', user_id: 'maya', last_contact_on: null, next_touchpoint: { title: 'Home anniversary', on: '2026-11-02', overdue: true } }] }, state.failure ? 500 : 200)
    if (path.endsWith('/billing')) return send({ test_mode: true, plans: [{ slug: 'growth', name: 'Growth', monthly_price_cents: 0, seats: 12, properties: 175 }], subscription: options.active === false ? null : { plan: 'growth', active: true, mode: 'test', status: 'active', monthly_price_cents: 0, current_period_end: '2027-01-09T00:00:00Z', cancel_at_period_end: false, revision: 1 }, quotes: [] })
    if (path.endsWith('/operations')) return send({ items: options.pending ? [{ operation_id: 'op', action: 'reassign', state: 'pending', property_ids: ['home'], source_user_ids: ['lee'], target_user_id: 'maya', blockers: [{ code: 'processing_in_progress', count: 2 }], created_at: '2026-12-13' }] : [] })
    if (path.endsWith('/agents')) return send({ items: [{ user_id: 'maya', name: 'Maya Torres', email: 'maya@example.com', role: 'agent', active: true, agent_seat: true, revision: 1, property_limit: 20, active_properties: 10, pending_properties: 0, stored_properties: 0, clients: 9, due_count: 5, overdue_count: 2, last_contact_on: null }], invitations: [] })
    return send({ items: [] })
  })
  return state
}

test('API limits, team activity and check-ins render; invite opens the form', async ({ page }, info) => {
  const state = await setup(page)
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto('/broker')
  await expect(page.getByRole('heading', { name: 'Plan limits' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Agent seats' })).toHaveAttribute('aria-valuemax', '12')
  await expect(page.getByRole('progressbar', { name: 'Allocated to agents' })).toHaveAttribute('aria-valuenow', '60')
  // Homes waiting on a change still count toward the limit.
  await expect(page.getByRole('progressbar', { name: 'Active properties' })).toHaveAttribute('aria-valuenow', '52')
  const checkIn = page.getByRole('row', { name: /Dana Smith/ })
  await expect(checkIn).toContainText('Maya Torres')
  await expect(checkIn).toContainText('No contact logged')
  await expect(page.getByRole('link', { name: "View Maya Torres's desk" })).toHaveAttribute('href', '/broker/agents/maya')
  await expect(page.getByRole('button', { name: /send|message|nudge/i })).toHaveCount(0)
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Brokerage Dashboard' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('region', { name: 'Pending operation' })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('plan.png'), fullPage: true })
  expect(state.writes).toEqual([])
  await page.getByRole('link', { name: 'Invite agent', exact: true }).first().click()
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused()
})

test('no plan disables invitation and hides active content', async ({ page }, info) => {
  await setup(page, { active: false, pending: true })
  await page.goto('/broker')
  await expect(page.getByRole('heading', { name: 'Choose a plan to get started.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Invite agent' })).toBeDisabled()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Agent roster' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Pending operation' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('no-plan.png'), fullPage: true })
})

test('pending banner, tablet sidebar and mobile navigation', async ({ page }, info) => {
  await setup(page, { pending: true })
  await page.goto('/broker')
  await expect(page.getByRole('region', { name: 'Pending operation' })).toContainText('Reassignment of 1 property to Maya Torres is waiting on: Property processing still in progress (2).')
  await page.screenshot({ path: info.outputPath('pending.png'), fullPage: true })
  await page.setViewportSize({ width: 900, height: 1000 })
  await expect(page.locator('aside')).toHaveCSS('width', '240px')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('navigation')).toBeHidden()
  await page.getByRole('button', { name: 'Open brokerage navigation' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('mobile.png'), fullPage: true })
})

test('loading preserves shell; error retries without fake zero counts', async ({ page }) => {
  const state = await setup(page, { failure: true, delayed: true })
  await page.goto('/broker')
  await expect(page.getByRole('heading', { name: 'Team overview', exact: true })).toBeVisible()
  await expect(page.getByRole('status', { name: 'Loading brokerage' })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't load your brokerage." })).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  state.failure = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Plan limits' })).toBeVisible()
})

test('membership 404 redirects to brokerage login', async ({ page }) => {
  await setup(page, { membershipStatus: 404 })
  await page.goto('/broker')
  await expect(page).toHaveURL(/\/broker\/login\?access=denied$/, { timeout: 20_000 })
})
