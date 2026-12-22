import { expect, test, type Page } from '@playwright/test'

const SESSION = 'cs_test_a1B2c3'

/** Billing status reports an active Core subscription once `paidFromCall` status requests have been made. */
async function setup(page: Page, paidFromCall = Infinity) {
  const state = { statusCalls: 0, paidFromCall }
  await page.addInitScript(() => {
    localStorage.setItem('userId', 'billing-test')
    localStorage.setItem('authToken', 'fixture-token')
  })
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    const send = (json: unknown, status = 200) => route.fulfill({ status, json })
    if (path === '/api/billing/status') {
      state.statusCalls += 1
      const paid = state.statusCalls >= state.paidFromCall
      return send({
        user_id: 'billing-test', funding_source: 'individual', plan: paid ? 'core' : 'free', plan_name: paid ? 'Core Plan' : 'Free',
        monthly_cost: paid ? 49 : 0, has_subscription: paid, status: paid ? 'active' : 'free', property_limit: paid ? 15 : 2,
        total_properties: 1, suspended_message_count: 0,
        subscription: paid ? { plan: 'core', plan_name: 'Core Plan', monthly_cost: 49, status: 'active', cancel_at_period_end: false, current_period_end: '2027-01-01' } : null,
      })
    }
    if (path === '/api/auth/user/me') return send({ id: 'billing-test', first_name: 'David', last_name: 'Citro' })
    return send([])
  })
  return state
}

/** Advance the page's fake clock one poll at a time, letting each status request settle in between. */
async function pollUntil(page: Page, heading: string) {
  for (let i = 0; i < 15; i++) {
    if (await page.getByRole('heading', { name: heading }).isVisible()) return
    await page.clock.runFor(2_100)
  }
}

test('a visit without a checkout session never claims a payment', async ({ page }) => {
  await setup(page, 1)
  for (const url of ['/billing/success', '/billing/success?session_id=not-a-session']) {
    await page.goto(url)
    await expect(page.getByRole('heading', { name: 'No payment to confirm' })).toBeVisible()
    await expect(page.getByText('Payment Successful!')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Go to billing' })).toBeVisible()
  }
})

test('an unconfirmed checkout says so, and Check again confirms once the plan is active', async ({ page }) => {
  await page.clock.install()
  const state = await setup(page)
  await page.goto(`/billing/success?session_id=${SESSION}`)
  await expect(page.getByRole('heading', { name: 'Confirming your payment…' })).toBeVisible()
  await expect(page.getByText('Payment Successful!')).toHaveCount(0)
  await pollUntil(page, 'We couldn’t confirm your payment yet')
  await expect(page.getByRole('heading', { name: 'We couldn’t confirm your payment yet' })).toBeVisible()
  // It gave up polling and does not redirect.
  const calls = state.statusCalls
  expect(calls).toBeGreaterThanOrEqual(10)
  await page.clock.runFor(10_000)
  expect(state.statusCalls).toBe(calls)
  await expect(page).toHaveURL(/\/billing\/success/)

  state.paidFromCall = state.statusCalls + 1
  await page.getByRole('button', { name: 'Check again' }).click()
  await expect(page.getByRole('heading', { name: 'Payment Successful!' })).toBeVisible()
  await expect(page.getByText('Core Plan')).toBeVisible()
})

test('a checkout confirmed after the webhook lands shows success and goes to the dashboard', async ({ page }) => {
  await page.clock.install()
  await setup(page, 3)
  await page.goto(`/billing/success?session_id=${SESSION}`)
  await expect(page.getByRole('heading', { name: 'Confirming your payment…' })).toBeVisible()
  await pollUntil(page, 'Payment Successful!')
  await expect(page.getByRole('heading', { name: 'Payment Successful!' })).toBeVisible()
  for (let i = 0; i < 6; i++) await page.clock.runFor(1_000)
  await expect(page).toHaveURL(/\/dashboard/)
})
