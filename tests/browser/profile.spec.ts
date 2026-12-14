import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, theme = 'light', broker = false, failSms = false) {
  await page.addInitScript(theme => {
    localStorage.setItem('userId', 'profile-test'); localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userName', 'David Citro'); localStorage.setItem('theme', theme)
  }, theme)
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    switch (path) {
      case '/api/auth/user/me': return send({ user_id: 'profile-test', first_name: 'David', last_name: 'Citro', role: 'realtor', email: 'david.citro@example.com', mobile_number: '+17274234870', email_verified: false, phone_verified: true, sms_consent: true, capabilities: { paid: true, features: {} } })
      case '/api/auth/user/me/sms-consent': return failSms ? send({ detail: 'Unable to save text alerts' }, 500) : send({ sms_consent: route.request().postDataJSON().consent })
      case '/api/billing/status': return send({ user_id: 'profile-test', funding_source: broker ? 'brokerage' : 'individual', brokerage_name: broker ? 'Coastal Realty' : null, has_subscription: !broker, plan: broker ? 'brokerage' : 'core', plan_name: 'Core plan', monthly_cost: broker ? 0 : 49, total_properties: 18, active_properties: 18, property_limit: 25, status: 'active', paused_count: broker ? 0 : 3, paused_reason: broker ? null : 'payment_failed', subscription: null })
      case '/api/brokerages/me': return send({ membership: null })
      case '/api/property/bulk-upload/quota': return send({ current_count: 18, max_allowed: 25, remaining: 7, can_bulk_upload: true })
      case '/api/property/my-properties': return send(['Jane Cooper', 'Marcus Reed', 'Priya Shah'].map((client_name, i) => ({ property_id: `p${i}`, client_name, property_name: `${i + 1} Palm Avenue` })))
      case '/api/process/my-processes': return send(['completed', 'processing', 'failed'].map((status, i) => ({ process_id: `a${i}`, property_id: `p${i}`, status, process_start: `2026-12-${12-i}T12:00:00Z` })))
      default: return send({ detail: 'Not mocked' }, 404)
    }
  })
  await page.goto('/profile')
  await expect(page.getByRole('heading', { name: 'David Citro' })).toBeVisible()
  await expect(page.locator('#billing')).toContainText('18 of 25')
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' })
}

for (const theme of ['light', 'dark']) {
  for (const broker of [false, true]) {
    test(`desktop ${theme} ${broker ? 'brokerage' : 'agent'}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 1100 })
      await setup(page, theme, broker)
      await expect(page.locator('.billing-banner')).toHaveCount(broker ? 0 : 1)
      await expect(page.locator('a[aria-current="page"][href="/profile"]:visible').first()).toBeVisible()
      await expect(page.locator('.pf-activity').first().getByRole('listitem')).toHaveCount(3)
      await page.screenshot({ path: `.preview/profile-desktop-${broker ? 'brokerage' : 'agent'}-${theme}.png` })
    })
  }
  test(`mobile ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await setup(page, theme)
    await expect(page.locator('.pf-mobile-inline')).toBeVisible()
    await expect(page.locator('.pf-mobile-inline')).toContainText('$49/mo')
    await expect(page.getByRole('region', { name: 'Property processing', exact: true })).toBeHidden()
    await expect(page.locator('.pf-page')).toBeVisible()
    expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth <= document.querySelector('main')!.clientWidth)).toBe(true)
    await page.screenshot({ path: `.preview/profile-mobile-top-${theme}.png` })
    await page.getByRole('button', { name: 'Log out', exact: true }).last().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `.preview/profile-mobile-bottom-${theme}.png` })
  })
}
test('shared consent saves and rolls back failed writes', async ({ page }) => {
  await setup(page, 'light', false, true)
  const toggle = page.locator('#profile-sms')
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await toggle.click()
  await expect(page.locator('.pf-toast')).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await page.route('**/api/auth/user/me/sms-consent', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ sms_consent: false }) }))
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(page.getByRole('switch', { name: /text alerts/i }).first()).toHaveAttribute('aria-checked', 'false')
})
test('billing failure stays in its card and retries', async ({ page }) => {
  await setup(page)
  await page.route('**/api/billing/status', route => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }))
  await page.evaluate(() => window.dispatchEvent(new Event('viano:billing-changed')))
  await expect(page.locator('#billing')).toContainText('Unable to load your plan')
  await expect(page.getByRole('heading', { name: 'David Citro' })).toBeVisible()
  await page.unroute('**/api/billing/status')
  await page.locator('#billing').getByRole('button', { name: 'Retry' }).click()
  await expect(page.locator('#billing')).toContainText('18 of 25')
})

test('tablet breakpoint, editing, verification, and activity keyboard access', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await setup(page)
  await expect(page.getByRole('region', { name: 'Property processing', exact: true })).toBeVisible()
  await expect(page.locator('a[aria-current="page"][href="/profile"]:visible').first()).toBeVisible()
  await page.getByRole('button', { name: 'Edit profile', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Edit Profile', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'View all', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Recent activity' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Recent activity' })).toBeHidden()
  await page.route('**/api/auth/**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true }) }))
  await page.getByRole('button', { name: 'Verify email', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Verify Email', exact: true })).toBeVisible()
})

test('unverified phone disables consent without hiding the disclosure', async ({ page }) => {
  await setup(page)
  await page.route('**/api/auth/user/me', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ user_id: 'profile-test', first_name: 'David', last_name: 'Citro', mobile_number: '+442079460958', phone_verified: false, email: 'david@example.com', capabilities: { features: {} } }) }))
  await page.reload()
  await expect(page.locator('#profile-sms')).toBeDisabled()
  await expect(page.locator('#text-alerts')).toContainText('Verify your phone')
  await expect(page.locator('.pf-consent')).toContainText('+44 20 7946 0958')
})
