import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, authenticated = false, agent = false) {
  const state = { active: false, revision: 1, plan: 'growth', quote: false, emailAvailable: true,
    member: true, verified: true, testMode: true, conflict: false,
    writes: [] as { path: string; body: Record<string, unknown> }[] }
  if (authenticated) await page.addInitScript(() => { localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userId', 'u'); localStorage.setItem('userName', 'Test Owner') })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return url.origin === 'http://127.0.0.1:3100' ? route.continue() : route.abort()
    const body = req.postData() ? req.postDataJSON() as Record<string, unknown> : {}
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (req.method() !== 'GET') state.writes.push({ path, body })
    if (path === '/api/auth/otp/preregister/send') return send({ success: body.email ? state.emailAvailable : true, message: 'Code sent' })
    if (path === '/api/auth/brokerage/signup' || path === '/api/auth/signup') return send({ success: true, user_id: 'u', message: 'Created' })
    if (path === '/api/auth/brokerage/login' || path === '/api/auth/login') return send({ success: true, user_id: 'u', email: 'owner@example.com', first_name: 'Test', last_name: 'Owner', access_token: 'test-token', refresh_token: 'refresh' })
    if (path === '/api/auth/user/me') return send({ user_id: 'u', first_name: 'Test', last_name: 'Owner', email_verified: state.verified, sms_consent: false })
    if (path === '/api/auth/otp/email/send') return send({ success: true, message: 'Code sent' })
    if (path === '/api/auth/otp/email/verify') { state.verified = true; return send({ success: true, email_verified: true }) }
    if (path === '/api/brokerages/register') { state.member = true; return send({}) }
    if (path === '/api/billing/status') return send({ has_subscription: false, funding_source: agent ? 'brokerage' : 'individual', brokerage_name: 'QA Realty', capabilities: { permit_verification: { allowed: agent, next_boundary: null } } })
    if (path === '/api/brokerages/me') return send({ membership: state.member ? { brokerage_id: 'firm', name: 'QA Realty', role: agent ? 'agent' : 'broker', can_manage: !agent, agent_seat: agent, property_limit: 10 } : null })
    if (path === '/api/brokerages/firm/overview') return send({ name: 'QA Realty', seat_limit: 10, seats_reserved: 1, property_limit: 150, allocated_properties: 0, active_properties: 0, stored_properties: 0, pending_properties: 0, billing_policy: 'brokerage_funded' })
    if (path === '/api/brokerages/firm/billing') return send({ test_mode: state.testMode, plans: [
      { slug: 'starter', name: 'Starter', monthly_price_cents: 9900, seats: 3, properties: 30 },
      { slug: 'growth', name: 'Growth', monthly_price_cents: 24900, seats: 10, properties: 150 },
      { slug: 'scale', name: 'Scale', monthly_price_cents: 49900, seats: 25, properties: 500 }],
      subscription: { plan: state.active ? state.plan : null, status: state.active ? 'active' : 'pending', active: state.active, mode: 'test', revision: state.revision, current_period_end: '2027-01-01', cancel_at_period_end: false },
      quotes: state.quote ? [{ request_id: 'quote1', seats: 30, properties: 600, notes: '', status: 'requested' }] : [] })
    if (path === '/api/brokerages/firm/billing/test-activate') {
      if (state.conflict) return send({ detail: { code: 'revision_conflict', message: 'This record changed. Refresh it and review a new preview before confirming.' } }, 409)
      state.active = true; state.revision++; state.plan = String(body.plan); return send({})
    }
    if (path === '/api/brokerages/firm/billing/quote') { state.quote = true; return send({ request_id: 'quote1', status: 'requested' }) }
    if (path === '/api/brokerages/firm/properties') return send({ items: [], total: 0 })
    if (path === '/api/brokerages/firm/enrollment-candidates') return send({ items: [] })
    if (path === '/api/brokerages/invitations/preview') return send({ name: 'QA Realty', email: 'owner@example.com', property_limit: 10 })
    if (path === '/api/brokerages/invitations/accept') return send({ membership: { brokerage_id: 'firm' } })
    return send({ detail: 'Unexpected API ' + path }, 404)
  })
  return state
}

async function accountInfo(page: Page) {
  await page.getByLabel('Company name').fill('QA Realty')
  await page.getByPlaceholder('First Name *', { exact: true }).fill('Test')
  await page.getByPlaceholder('Last Name *', { exact: true }).fill('Owner')
  await page.getByPlaceholder('Email *', { exact: true }).fill('owner@example.com')
  await page.getByPlaceholder('Username *', { exact: true }).fill('qa_owner')
  await page.getByPlaceholder('Mobile Number *', { exact: true }).fill('2025550123')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
}

test('company signup verifies both channels and submits company metadata to its own endpoint', async ({ page }, testInfo) => {
  const state = await setup(page)
  await page.goto('/broker/signup')
  await expect(page.getByRole('heading', { name: 'Create your brokerage account' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('broker-signup-desktop.png'), fullPage: true })
  await accountInfo(page)
  const digits = page.locator('input[maxlength="1"]')
  await expect(digits).toHaveCount(12)
  for (let i = 0; i < 12; i++) await digits.nth(i).fill(String(i % 6 + 1))
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByPlaceholder('Password *', { exact: true }).fill('TestPassword1!')
  await page.getByPlaceholder('Confirm Password *', { exact: true }).fill('TestPassword1!')
  await page.getByRole('button', { name: 'Create your brokerage account', exact: true }).click()
  await expect(page).toHaveURL(/\/broker\/login\?next=/)
  expect(state.writes.find(w => w.path === '/api/auth/brokerage/signup')?.body).toMatchObject({ company_name: 'QA Realty', email_otp: '123456', phone_otp: '123456' })
})

test('company signup cannot skip unavailable email verification', async ({ page }) => {
  const state = await setup(page); state.emailAvailable = false
  await page.goto('/broker/signup'); await accountInfo(page)
  await expect(page.getByText(/Email verification is required to join or create a brokerage/)).toBeVisible()
  expect(state.writes.some(w => w.path.endsWith('/signup'))).toBe(false)
})

test('company login uses the brokerage endpoint and opens its workspace', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/broker/login')
  await page.getByPlaceholder('Email', { exact: true }).fill('owner@example.com')
  await page.getByPlaceholder('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Portfolio overview' })).toBeVisible()
  expect(state.writes.some(w => w.path === '/api/auth/brokerage/login')).toBe(true)
})

test('plans require explicit test confirmation and custom quote persists without payment', async ({ page }, testInfo) => {
  const state = await setup(page, true)
  await page.goto('/broker/plans')
  await expect(page.getByText(/No card is charged/)).toBeVisible()
  await page.getByRole('button', { name: 'Choose Growth' }).click()
  expect(state.writes).toHaveLength(0)
  await page.getByRole('button', { name: 'Confirm test activation' }).click()
  await expect(page.getByText(/Test plan activated/)).toBeVisible()
  expect(state.writes[0].body).toEqual({ plan: 'growth', expected_revision: 1 })
  await page.getByRole('button', { name: 'Request a custom quote' }).click()
  await expect(page.getByText(/Request quote1:/)).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Request a custom quote' })).toBeDisabled()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('broker-plans-mobile.png'), fullPage: true })
})

test('invitation token survives same-tab login and is cleared after acceptance', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/broker/invitation#token=invite-token-123456789012345')
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await page.getByPlaceholder('Email', { exact: true }).fill('owner@example.com')
  await page.getByPlaceholder('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('button', { name: 'Log In', exact: true }).click()
  await expect(page).toHaveURL(/\/broker\/invitation$/)
  await page.getByRole('button', { name: 'Review invitation' }).click()
  await page.getByRole('button', { name: 'Accept invitation' }).click()
  await expect(page.getByText('Invitation accepted.')).toBeVisible()
  expect(state.writes.find(w => w.path.endsWith('/invitations/accept'))?.body.token).toBe('invite-token-123456789012345')
  expect(await page.evaluate(() => sessionStorage.getItem('brokerInvitationToken'))).toBeNull()
})

test('sponsored agent sees company funding instead of an individual upgrade prompt', async ({ page }) => {
  await setup(page, true, true)
  await page.goto('/broker/properties')
  await expect(page.getByRole('button', { name: 'Covered by brokerage' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Upgrade Plan', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Plans', exact: true })).toHaveCount(0)
})

test('existing account verifies email before registering a company', async ({ page }) => {
  const state = await setup(page, true); state.member = false; state.verified = false
  await page.goto('/broker/register')
  await expect(page.getByRole('button', { name: 'Create company' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Send email code' }).click()
  await page.getByLabel('Email verification code').fill('123456')
  await page.getByRole('button', { name: 'Verify email', exact: true }).click()
  await page.getByLabel('Company name').fill('New Company')
  await page.getByRole('button', { name: 'Create company' }).click()
  await expect(page).toHaveURL(/\/broker\/plans$/)
  expect(state.writes.find(w => w.path === '/api/brokerages/register')?.body).toEqual({ name: 'New Company' })
})

test('disabled test activation still permits a custom quote', async ({ page }) => {
  const state = await setup(page, true); state.testMode = false
  await page.goto('/broker/plans')
  await expect(page.getByRole('button', { name: 'Choose Starter' })).toBeDisabled()
  await page.getByRole('button', { name: 'Request a custom quote' }).click()
  await expect(page.getByText(/Request quote1:/)).toBeVisible()
  expect(state.writes.some(w => w.path.endsWith('/test-activate'))).toBe(false)
})

test('plan conflict preserves the review and does not claim activation succeeded', async ({ page }) => {
  const state = await setup(page, true); state.conflict = true
  await page.goto('/broker/plans')
  await page.getByRole('button', { name: 'Choose Starter' }).click()
  await page.getByRole('button', { name: 'Confirm test activation' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'This record changed' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm test activation' })).toBeVisible()
  await expect(page.getByText(/Test plan activated/)).toHaveCount(0)
})
