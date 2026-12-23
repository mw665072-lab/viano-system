import { test, expect, type Page } from '@playwright/test'

/** A signed-in agent on a slow connection: the access check and every other request take `delay` ms. */
async function setup(page: Page, delay: number, canManage = false) {
  await page.addInitScript(() => {
    localStorage.setItem('authToken', 'token'); localStorage.setItem('userId', 'u'); localStorage.setItem('userName', 'Alex Morgan')
    // Record every frame-level appearance of the full-page access check, however short.
    const seen: string[] = []
    Object.assign(window, { accessChecks: seen })
    new MutationObserver(() => {
      if (/Checking (account|brokerage) access/.test(document.body?.innerText ?? '')) seen.push(location.pathname)
    }).observe(document, { childList: true, subtree: true })
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    await new Promise(resolve => setTimeout(resolve, delay))
    if (path === '/api/brokerages/me') return route.fulfill({ json: { membership: canManage ? { brokerage_id: 'firm', name: 'QA Realty', role: 'broker', can_manage: true, agent_seat: false, property_limit: 10 } : null } })
    if (path === '/api/auth/user/me') return route.fulfill({ json: { user_id: 'u', email: 'a@example.com', first_name: 'Alex', last_name: 'Morgan', role: 'Realtor', sms_consent: false } })
    if (path === '/api/billing/status') return route.fulfill({ json: { has_subscription: false, capabilities: {}, free_property_limit: 2 } })
    return route.fulfill({ status: 404, json: { detail: 'Not needed here' } }).catch(() => {})
  })
}

for (const delay of [0, 600]) {
  test(`the sidebar and header stay up between pages with ${delay}ms requests`, async ({ page }) => {
    test.setTimeout(60_000)
    await setup(page, delay)
    await page.goto('/dashboard')
    const nav = page.getByRole('navigation').filter({ hasText: 'Manage Properties' }).first()
    await expect(page.locator('[data-loading-frame]')).toHaveCount(0, { timeout: 15_000 })
    await expect(nav).toBeVisible({ timeout: 15_000 })
    await nav.evaluate(element => { element.setAttribute('data-kept', 'yes') })
    await page.evaluate(() => { (window as unknown as { accessChecks: string[] }).accessChecks.length = 0 })
    for (const [name, url] of [['Manage Properties', /\/manage-properties$/], ['Messages', /\/messages/], ['Contractors', /\/contractors$/], ['Dashboard', /\/dashboard$/]] as const) {
      await nav.getByRole('button', { name }).click({ timeout: 10_000 })
      await expect(page).toHaveURL(url, { timeout: 15_000 })
      await expect(nav).toHaveAttribute('data-kept', 'yes')
    }
    expect(await page.evaluate(() => (window as unknown as { accessChecks: string[] }).accessChecks)).toEqual([])
  })
}

test('the first check shows the app frame, and a brokerage admin still never loads agent pages', async ({ page }, info) => {
  await setup(page, 1500, true)
  const agentRequests: string[] = []
  page.on('request', request => { if (/\/api\/(property|billing)\//.test(request.url())) agentRequests.push(request.url()) })
  await page.goto('/dashboard')
  await expect(page.getByRole('status').filter({ hasText: 'Checking account access…' })).toBeVisible()
  // Real menu and header text, and this page's own skeleton, while the answer is on its way.
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome Back, Alex!' })).toBeVisible()
  for (const name of ['Dashboard', 'Messages', 'Manage Properties', 'Contractors']) await expect(page.getByRole('link', { name, exact: true })).toBeVisible()
  await expect(page.locator('[data-page-skeleton="/dashboard"]')).toBeVisible()
  await page.screenshot({ path: info.outputPath('first-check.png') })
  await expect(page).toHaveURL(/\/broker$/, { timeout: 15_000 })
  expect(agentRequests).toEqual([])
})
