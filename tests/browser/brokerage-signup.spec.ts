import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, authenticated = false, agent = false) {
  const state = { active: false, revision: 1, plan: 'growth', quote: false, cancelled: false, fullAllocation: false, pendingProperty: false, smallPlan: false, textAvailable: true,
    member: true, verified: true, testMode: true, conflict: false, allocation: 15, agentRevision: 1, loginDenied: false, wrongInviteEmail: false, brokerLoginGate: null as Promise<void> | null,
    writes: [] as { path: string; body: Record<string, unknown> }[] }
  if (authenticated) await page.addInitScript(() => { localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userId', 'u'); localStorage.setItem('userName', 'Test Owner') })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return ['http://127.0.0.1:3100', 'http://localhost:3000'].includes(url.origin) ? route.continue() : route.abort()
    const body = req.postData() ? req.postDataJSON() as Record<string, unknown> : {}
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (req.method() !== 'GET') state.writes.push({ path, body })
    if (path === '/api/auth/otp/preregister/send') return send({ success: body.phone ? state.textAvailable : false, message: 'Code sent' })
    if (path === '/api/auth/brokerage/signup' && body.phone_otp === '654321') return send({ detail: { code: 'form_code_incorrect', message: 'Invalid or expired phone verification code' } }, 400)
    if (path === '/api/auth/brokerage/signup' || path === '/api/auth/signup') return send({ success: true, user_id: 'u', message: 'Created' })
    if (path === '/api/auth/brokerage/login' && state.loginDenied) return send({ detail: 'Requires broker' }, 403)
    if (path === '/api/auth/login' && state.member && !agent) return send({ detail: { code: 'brokerage_login_required' } }, 403)
    if (path === '/api/auth/brokerage/login') await state.brokerLoginGate
    if (path === '/api/auth/brokerage/login' || path === '/api/auth/login') return send({ success: true, user_id: 'u', email: 'owner@example.com', first_name: 'Test', last_name: 'Owner', access_token: 'test-token', refresh_token: 'refresh' })
    if (path === '/api/auth/user/me') return send({ user_id: 'u', first_name: 'Test', last_name: 'Owner', email: 'owner@example.com', mobile_number: '+17275550112', email_verified: false, phone_verified: state.verified, sms_consent: false })
    if (path === '/api/auth/otp/phone/send') return send({ success: true, message: 'Code sent' })
    if (path === '/api/auth/otp/phone/verify') { state.verified = true; return send({ success: true, phone_verified: true }) }
    if (path === '/api/brokerages/register') { state.member = true; return send({}) }
    if (path === '/api/billing/status') return send({
      user_id: 'u', has_subscription: agent, funding_source: agent ? 'brokerage' : 'individual', brokerage_name: 'QA Realty',
      total_properties: 7, active_properties: 6, property_limit: 10, plan: agent ? 'brokerage' : 'free', plan_name: agent ? 'Brokerage plan' : 'Free Plan', monthly_cost: 0,
      subscription: agent ? { status: 'active', plan: 'core', plan_name: 'Core', monthly_cost: 49 } : null,
      capabilities: { permit_verification: { allowed: agent, next_boundary: null } },
    })
    if (path === '/api/property/bulk-upload/quota') return send({
      remaining: state.fullAllocation ? 0 : 3, upload_slots: state.fullAllocation ? 0 : 3, current_count: state.fullAllocation ? 10 : 7,
      max_allowed: 10, pending_drafts: 0, ...(agent ? { brokerage_allocation: { used: state.fullAllocation ? 10 : 7, limit: 10 } } : {}),
    })
    const locked = { property_id: 'stored-home', property_name: 'Bayview Cottage', address: '120 Bayshore Drive', location: 'Tampa, FL',
      client_name: 'Jamie Rivera', status: state.pendingProperty ? 'broker_hold' : 'stored', created_at: '2026-12-05T00:00:00Z', inspection_date: '2026-12-05' }
    if (path === '/api/property/my-properties') return send(agent && url.searchParams.get('include_brokerage_locked') === 'true' ? [locked] : [])
    if (path === '/api/property/my-properties/stored-home') return send(locked)
    if (path === '/api/property/my-properties/stored-home/systems' || path === '/api/documents/property/stored-home' || path === '/api/process/my-processes') return send([])
    if (path === '/api/billing/portal') return send({ portal_url: 'https://billing.example.com' })
    if (path === '/api/brokerages/me') return send({ membership: state.member ? { brokerage_id: 'firm', name: 'QA Realty', role: agent ? 'agent' : 'broker', broker_name: agent ? 'Sam Rivera' : undefined, can_manage: !agent, agent_seat: agent, property_limit: 10 } : null })
    if (path === '/api/brokerages/firm/overview') return send({ name: 'QA Realty', seat_limit: 10, seats_reserved: 1, property_limit: 150, allocated_properties: state.smallPlan ? 38 : state.active ? 21 : 0, active_properties: state.active ? 18 : 0, stored_properties: state.active ? 3 : 0, pending_properties: state.active ? 1 : 0, billing_policy: 'brokerage_funded' })
    if (path === '/api/brokerages/firm/billing') return send({ test_mode: state.testMode, plans: [
      { slug: 'starter', name: 'Starter', monthly_price_cents: 9900, seats: 3, properties: 30 },
      { slug: 'growth', name: 'Growth', monthly_price_cents: 24900, seats: 10, properties: 150 },
      { slug: 'scale', name: 'Scale', monthly_price_cents: 49900, seats: 25, properties: 500 }],
      subscription: { plan: state.active ? state.plan : null, status: state.active ? 'active' : 'pending', active: state.active, mode: 'test', revision: state.revision, current_period_end: '2027-01-01', cancel_at_period_end: state.cancelled },
      quotes: state.quote ? [{ request_id: 'quote1', seats: 30, properties: 600, notes: '', status: 'requested', created_at: '2026-12-15' }] : [] })
    if (path === '/api/brokerages/firm/billing/test-activate') {
      if (state.conflict) return send({ detail: { code: 'revision_conflict', message: 'This record changed. Refresh it and review a new preview before confirming.' } }, 409)
      state.active = true; state.revision++; state.plan = String(body.plan); return send({})
    }
    if (path === '/api/brokerages/firm/billing/cancel') {
      state.cancelled = true
      return send({ subscription: { plan: state.plan, status: 'active', active: true, mode: 'test', revision: ++state.revision, current_period_end: '2027-01-01', cancel_at_period_end: true } })
    }
    if (path === '/api/brokerages/firm/billing/quote') { state.quote = true; return send({ request_id: 'quote1', status: 'requested' }) }
    if (path === '/api/brokerages/firm/operations') return send({ items: state.active ? [{ operation_id: 'op', action: 'reassign', state: 'pending', property_ids: ['home'], target_user_id: 'u', blockers: [{ code: 'delivery_cleanup_pending', count: 2 }] }] : [] })
    if (path === '/api/brokerages/firm/agents') return send({ items: [
      { user_id: 'u', name: 'Test Owner', email: 'owner@example.com', role: 'broker', active: true, agent_seat: false, revision: 1, property_limit: 0, active_properties: 0, pending_properties: 0, stored_properties: 0 },
      { user_id: 'agent', name: 'Jamie Rivera', email: 'jamie@example.com', role: 'agent', active: true, agent_seat: true, revision: state.agentRevision, property_limit: state.allocation, active_properties: 4, pending_properties: 1, stored_properties: 2 }],
      invitations: [{ invitation_id: 'existing', email: 'new@example.com', expires_at: '2027-01-01', property_limit: 8 }] })
    if (path === '/api/brokerages/firm/invitations') return send({ token: 'sample-invite-token-123456', expires_at: '2027-01-01' })
    if (path === '/api/brokerages/firm/properties/home') return send({ property_id: 'home', name: 'Bayview Cottage', user_id: 'agent', status: 'broker_hold' })
    if (path === '/api/brokerages/firm/agents/agent/allocation') {
      if (body.expected_revision !== state.agentRevision) return send({ detail: { code: 'revision_conflict' } }, 409)
      if (Number(body.property_limit) < 5) return send({ detail: { code: 'allocation_below_usage' } }, 409)
      state.allocation = Number(body.property_limit)
      return send({ revision: ++state.agentRevision })
    }
    if (path === '/api/brokerages/firm/agents/agent/removal-preview') return send({ user_id: 'agent', revision: 1, total_properties: 2, can_remove: false, pending_target_operations: [], properties: [
      { property_id: 'home', name: 'Bayview Cottage', status: 'active' },
      { property_id: 'home2', name: 'Palm House', status: 'stored' }] })
    if (path === '/api/brokerages/firm/properties') return send({ items: [], total: 0 })
    if (path === '/api/brokerages/firm/enrollment-candidates') return send({ items: [] })
    if (path === '/api/brokerages/invitations/preview') return state.wrongInviteEmail
      ? send({ detail: { code: 'invited_email_mismatch' } }, 403)
      : send({ name: 'QA Realty', email: 'owner@example.com', property_limit: 10, expires_at: '2027-01-01' })
    if (path === '/api/brokerages/invitations/accept') return send({ membership: { brokerage_id: 'firm' } })
    return send({ detail: 'Unexpected API ' + path }, 404)
  })
  return state
}

async function accountInfo(page: Page) {
  await page.getByLabel('Company name').fill('QA Realty')
  await page.getByLabel('First name', { exact: true }).fill('Test')
  await page.getByLabel('Last name', { exact: true }).fill('Owner')
  await page.getByLabel('Work email').fill('owner@example.com')
  await page.getByLabel('Mobile number', { exact: true }).fill('7275550112')
  await page.getByLabel('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('checkbox', { name: /I agree/ }).check()
  await page.getByRole('button', { name: 'Send verification code' }).click()
}

test('company signup verifies only the SMS code on submit and opens plan onboarding', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/broker/signup')
  await accountInfo(page)
  await expect(page).toHaveURL(/\/broker\/signup\/verify$/)
  await expect(page.getByText('+1 (727) •••-••12', { exact: true })).toBeVisible()
  expect(state.writes).toEqual([{ path: '/api/auth/otp/preregister/send', body: { phone: '+17275550112' } }])
  await expect(page.getByRole('textbox', { name: 'Email code digit 1' })).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Text message code digit 1' }).fill('123')
  const submit = page.getByRole('button', { name: 'Verify and create company' })
  await expect(submit).toBeDisabled()
  await page.getByRole('link', { name: 'Change mobile number' }).click()
  await expect(page.getByLabel('Company name')).toHaveValue('QA Realty')
  await page.getByRole('button', { name: 'Send verification code' }).click()
  await expect(page.getByRole('textbox', { name: 'Text message code digit 3' })).toHaveValue('3')
  await page.getByRole('textbox', { name: 'Text message code digit 1' }).fill('123456')
  await submit.click()
  await expect(page).toHaveURL(/\/broker\/plans\?onboarding=1$/, { timeout: 20_000 })
  await expect(page.getByText('Choose a plan to get started.')).toBeVisible()
  const writes = state.writes.slice(1)
  expect(writes.map(w => w.path)).toEqual(['/api/auth/brokerage/signup', '/api/auth/brokerage/login'])
  expect(writes[0].body).toMatchObject({ company_name: 'QA Realty', phone_otp: '123456', mobile_number: '+17275550112' })
  expect(writes[0].body).not.toHaveProperty('username')
  expect(writes[0].body).not.toHaveProperty('email_otp')
})

test('company signup cannot skip unavailable SMS verification', async ({ page }) => {
  const state = await setup(page); state.textAvailable = false
  await page.goto('/broker/signup'); await accountInfo(page)
  await expect(page.getByText('Could not send the text code. Try again.', { exact: true })).toBeVisible()
  expect(state.writes.some(w => w.path.endsWith('/signup'))).toBe(false)
})

for (const width of [1440, 390]) {
  for (const theme of ['light', 'dark']) {
    test(`signup screenshots ${width} ${theme}`, async ({ page }, info) => {
      const state = await setup(page)
      await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 })
      await page.addInitScript(value => localStorage.setItem('theme', value), theme)
      const capture = async (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true, style: 'nextjs-portal { display: none }' })
      await page.goto('/broker/signup')
      const send = page.getByRole('button', { name: 'Send verification code' })
      await expect(send).toBeVisible()
      await capture('details-empty')
      await send.click()
      await expect(page.getByLabel('Company name')).toBeFocused()
      await capture('details-error')
      await accountInfo(page)
      await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible()
      const code = page.getByRole('textbox', { name: 'Text message code digit 1' })
      await code.fill('654')
      await capture('verify-text-partial')
      await code.fill('654321')
      await page.getByRole('button', { name: 'Verify and create company' }).click()
      await expect(page.getByText('That text code is wrong or expired.', { exact: false })).toBeVisible()
      await expect(code).toBeFocused()
      await capture('verify-wrong-code')
      if (width === 390) {
        await page.setViewportSize({ width: 360, height: 844 })
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        await page.setViewportSize({ width, height: 844 })
      }
      let releaseLogin!: () => void
      state.brokerLoginGate = new Promise<void>(resolve => { releaseLogin = resolve })
      try {
        await code.fill('123456')
        await page.getByRole('button', { name: 'Verify and create company' }).click()
        await expect(page.getByText('Verified', { exact: true })).toHaveCount(1)
        await capture('verify-text-accepted')
      } finally {
        releaseLogin()
      }
    })
  }
}

for (const theme of ['light', 'dark']) {
  test(`existing account screenshot ${theme}`, async ({ page }, info) => {
    const state = await setup(page, true)
    state.member = false
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.addInitScript(value => localStorage.setItem('theme', value), theme)
    await page.goto('/broker/register')
    await expect(page.getByRole('button', { name: 'Create company' })).toBeVisible()
    await expect(page.getByText(/Signed in as owner@example.com/)).toBeVisible()
    await page.screenshot({ path: info.outputPath('register.png'), fullPage: true, style: 'nextjs-portal { display: none }' })
  })
}

test('company login uses the brokerage endpoint and opens its workspace', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/broker/login', { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email', { exact: true }).fill('owner@example.com')
  await page.getByLabel('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Choose a plan to get started.' })).toBeVisible({ timeout: 20_000 })
  expect(state.writes.some(w => w.path === '/api/auth/brokerage/login')).toBe(true)
})

test('agent login directs brokerage administrators to Brokerage login and agent URLs stay blocked', async ({ page, context }) => {
  test.slow()
  const state = await setup(page)
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('owner@example.com')
  await page.getByLabel('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  const alert = page.getByRole('alert').filter({ hasText: 'This is a brokerage administrator account.' })
  await expect(alert).toBeVisible()
  expect(await page.evaluate(() => [localStorage.getItem('authToken'), sessionStorage.getItem('authToken')])).toEqual([null, null])
  await alert.getByRole('link', { name: 'Brokerage login' }).click()
  await expect(page.getByRole('heading', { name: 'Brokerage login', exact: true })).toBeVisible({ timeout: 20_000 })
  await page.getByLabel('Email', { exact: true }).fill('owner@example.com')
  await page.getByLabel('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('checkbox', { name: 'Keep me logged in' }).check()
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page).toHaveURL(/\/broker$/, { timeout: 20_000 })
  expect(state.writes.map(write => write.path)).toEqual(['/api/auth/login', '/api/auth/brokerage/login'])

  const newTab = await context.newPage()
  await setup(newTab)
  const agentRequests: string[] = []
  newTab.on('request', request => {
    const path = new URL(request.url()).pathname
    if (/^\/api\/(property|billing)\//.test(path)) agentRequests.push(path)
  })
  for (const path of ['/dashboard', '/manage-properties', '/billing']) {
    await newTab.goto(path, { waitUntil: 'domcontentloaded' })
    await expect(newTab).toHaveURL(/\/broker$/, { timeout: 20_000 })
  }
  expect(agentRequests).toEqual([])
})

for (const mobile of [false, true]) {
  test('broker can log out from the ' + (mobile ? 'mobile navigation' : 'desktop sidebar'), async ({ page }) => {
    await setup(page, true)
    if (mobile) await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/broker')
    if (mobile) await page.getByRole('button', { name: 'Open brokerage navigation' }).click()
    await page.getByRole('button', { name: 'Log out', exact: true }).click()
    await expect(page).toHaveURL(/\/broker\/login$/)
    await expect(page.getByRole('heading', { name: 'Brokerage login' })).toBeVisible()
    expect(await page.evaluate(() => [localStorage.getItem('authToken'), sessionStorage.getItem('authToken')])).toEqual([null, null])
  })
}

test('Stripe checkout waits for billing status and exposes the company portal', async ({ page }) => {
  await setup(page, true)
  let paymentConfirmed = false
  const checkoutUrl = 'https://checkout.stripe.com/test-session'
  const portalUrl = 'https://billing.stripe.com/test-session'
  await page.route(checkoutUrl, route => route.fulfill({ body: 'Stripe Checkout test' }))
  await page.route(portalUrl, route => route.fulfill({ body: 'Stripe billing portal test' }))
  const billingResponse = () => ({
    test_mode: false,
    stripe_test_mode: true,
    stripe_portal: paymentConfirmed,
    plans: [{ slug: 'growth', name: 'Growth', monthly_price_cents: 24900, seats: 10, properties: 150, stripe_checkout: true }],
    subscription: {
      plan: paymentConfirmed ? 'growth' : null, status: paymentConfirmed ? 'active' : 'pending',
      active: paymentConfirmed, mode: paymentConfirmed ? 'stripe_test' : 'test', revision: paymentConfirmed ? 2 : 1,
      current_period_end: paymentConfirmed ? '2027-01-01' : null, cancel_at_period_end: false,
    },
    quotes: [],
  })
  await page.route('**/api/brokerages/firm/billing', route => route.fulfill({ json: billingResponse() }))
  await page.route('**/api/brokerages/firm/billing/checkout/sync', route => route.fulfill({ json: billingResponse() }))
  await page.route('**/api/brokerages/firm/billing/checkout', async route => {
    expect(route.request().postDataJSON()).toEqual({ plan: 'growth', expected_revision: 1 })
    await route.fulfill({ json: { checkout_url: checkoutUrl } })
  })
  await page.route('**/api/brokerages/firm/billing/portal', route => route.fulfill({ json: { portal_url: portalUrl } }))
  await page.goto('/broker/plans')
  await page.getByRole('button', { name: 'Subscribe to Growth' }).click()
  await expect(page).toHaveURL(checkoutUrl)
  const initialCheck = page.waitForResponse(response => response.url().endsWith('/billing/checkout/sync'))
  await page.goto('/broker/plans?checkout=success')
  await initialCheck
  await expect(page.getByText('Waiting for Stripe to confirm your payment.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Manage billing' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Check status', exact: true })).toBeEnabled()
  paymentConfirmed = true
  await page.getByRole('button', { name: 'Check status' }).click()
  await expect(page.getByText('Payment confirmed. Your brokerage plan is active.')).toBeVisible()
  await page.getByRole('button', { name: 'Manage billing' }).click()
  await expect(page).toHaveURL(portalUrl)
})

test('plans require explicit test confirmation and custom quote persists without payment', async ({ page }, testInfo) => {
  const state = await setup(page, true)
  await page.goto('/broker/plans')
  await expect(page.getByText(/No card is taken/)).toBeVisible()
  await page.getByRole('button', { name: 'Switch to Growth' }).click()
  expect(state.writes).toHaveLength(0)
  await page.getByRole('button', { name: 'Confirm test activation' }).click()
  await expect(page.getByText(/Test plan activated/)).toBeVisible()
  expect(state.writes[0].body).toEqual({ plan: 'growth', expected_revision: 1 })
  await page.getByRole('button', { name: 'Request a quote' }).click()
  await expect(page.getByText('30 seats · 600 properties')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Request a quote' })).toBeDisabled()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('broker-plans-mobile.png'), fullPage: true })
})

test('invitation token survives same-tab login and is cleared after acceptance', async ({ page }) => {
  const state = await setup(page, false, true)
  await page.goto('/broker/invitation#token=invite-token-123456789012345')
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await page.getByLabel('Email', { exact: true }).fill('owner@example.com')
  await page.getByLabel('Password', { exact: true }).fill('TestPassword1!')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page).toHaveURL(/\/broker\/invitation$/)
  await page.getByRole('button', { name: 'Accept and join' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByText("You've joined QA Realty.")).toBeVisible()
  expect(state.writes.find(w => w.path.endsWith('/invitations/accept'))?.body.token).toBe('invite-token-123456789012345')
  expect(await page.evaluate(() => sessionStorage.getItem('brokerInvitationToken'))).toBeNull()
})

test('a signed-in brokerage agent sees the administrator login error', async ({ page }) => {
  await setup(page, true, true)
  await page.goto('/broker/properties')
  await expect(page).toHaveURL(/\/broker\/login\?access=denied$/, { timeout: 20_000 })
  await expect(page.getByText('This account is not a brokerage administrator.', { exact: false })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Brokerage navigation' })).toHaveCount(0)
})

test('existing account verifies its mobile number before registering a company', async ({ page }) => {
  const state = await setup(page, true); state.member = false; state.verified = false
  await page.goto('/broker/register')
  await expect(page.getByRole('button', { name: 'Create company' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Send text code' }).click()
  await page.getByRole('textbox', { name: 'Text message code digit 1' }).fill('123456')
  await page.getByRole('button', { name: 'Verify mobile number', exact: true }).click()
  await page.getByLabel('Company name').fill('New Company')
  await page.getByRole('button', { name: 'Create company' }).click()
  await expect(page).toHaveURL(/\/broker\/plans$/)
  expect(state.writes.find(w => w.path === '/api/brokerages/register')?.body).toEqual({ name: 'New Company' })
})

test('disabled test activation still permits a custom quote', async ({ page }) => {
  const state = await setup(page, true); state.testMode = false
  await page.goto('/broker/plans')
  await expect(page.getByRole('button', { name: 'Checkout unavailable' }).first()).toBeDisabled()
  await page.getByRole('button', { name: 'Request a quote' }).click()
  await expect(page.getByText('30 seats · 600 properties')).toBeVisible()
  expect(state.writes.some(w => w.path.endsWith('/test-activate'))).toBe(false)
})

test('plan conflict preserves the review and does not claim activation succeeded', async ({ page }) => {
  const state = await setup(page, true); state.conflict = true
  await page.goto('/broker/plans')
  await page.getByRole('button', { name: 'Switch to Starter' }).click()
  await page.getByRole('button', { name: 'Confirm test activation' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'This record changed' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm test activation' })).toBeVisible()
  await expect(page.getByText(/Test plan activated/)).toHaveCount(0)
})

for (const width of [1440, 390]) test(`brokerage redesign screenshots at ${width}px`, async ({ page }, info) => {
  test.setTimeout(100_000)
  const state = await setup(page, true)
  state.member = false
  await page.setViewportSize({ width, height: 960 })
  const screen = (name: string, fullPage = true) => page.screenshot({ path: info.outputPath(`${name}.png`), fullPage, style: 'nextjs-portal { display: none }' })

  await page.goto('/broker/agents')
  await expect(page.getByText('This account is not a brokerage administrator.', { exact: false })).toBeVisible()
  await screen('login-error')

  state.member = true
  await page.goto('/broker')
  await expect(page.getByRole('heading', { name: 'Choose a plan to get started.' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Invite agent' })).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Brokerage statistics' })).toHaveCount(0)
  await screen('overview-no-plan')

  state.active = true
  await page.reload()
  await expect(page.getByRole('region', { name: 'Brokerage statistics' })).toBeVisible()
  await expect(page.getByText(/Bayview Cottage.*Jamie Rivera/)).toBeVisible()
  await screen('overview')
  if (width === 390) {
    await page.getByRole('button', { name: 'Open brokerage navigation' }).click()
    const menu = page.getByRole('dialog', { name: 'Brokerage navigation' })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('link', { name: /Operations/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
  }

  await page.getByRole('link', { name: 'Invite agent', exact: true }).first().click()
  await expect(page.locator('#invite')).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Team', exact: true })).toBeVisible()
  await expect(page.getByText('Last broker')).toBeVisible()
  await screen('agents')
  await page.locator('#invite').fill('new.agent@example.com')
  await page.getByRole('button', { name: 'Create invite' }).click()
  const created = page.getByRole('dialog', { name: 'Invite created' })
  await expect(created.getByLabel('Invitation link')).toHaveValue(/\?token=sample-invite-token/)
  await screen('invite-created', false)
  await created.getByRole('button', { name: 'Done' }).click()

  await page.getByRole('row').filter({ hasText: 'Jamie Rivera' }).getByRole('button', { name: 'Remove' }).click()
  const removal = page.getByRole('dialog', { name: 'Remove Jamie Rivera?' })
  await expect(removal.getByText('Palm House')).toBeVisible()
  await expect(removal.getByRole('button', { name: 'Remove', exact: true })).toBeDisabled()
  await screen('remove-blocked', false)
  await removal.getByRole('link', { name: 'Review properties' }).click()
  await expect(page).toHaveURL(/\/broker\/properties\?agent=agent$/, { timeout: 20_000 })
  await expect(page.getByLabel('Assigned agent')).toHaveValue('agent')

  await page.goto('/broker/invitation?token=sample-invite-token-123456')
  await expect(page.getByRole('button', { name: 'Accept and join' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/All of your current properties/)).toBeVisible()
  await screen('invitation')
  state.wrongInviteEmail = true
  await page.reload()
  await expect(page.getByText('Sign in with the email address that received this invitation.')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Sign in with a different account' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Accept and join' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Verify your email in Profile' })).toHaveCount(0)
  await screen('invitation-email-error')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('agent allocation shows a safe inline error and saves with the current revision', async ({ page }) => {
  const state = await setup(page, true)
  state.active = true
  await page.goto('/broker/agents')
  const allocation = page.getByRole('spinbutton', { name: 'Allocation for Jamie Rivera' })
  await allocation.fill('2')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('The allocation cannot be lower than the properties already in use.')).toBeVisible()
  await expect(allocation).toHaveAttribute('aria-invalid', 'true')
  await allocation.fill('20')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)
  await expect(allocation).toHaveValue('20')
  expect(state.writes.at(-1)?.body).toEqual({ expected_revision: 1, property_limit: 20 })
})

for (const width of [1440, 390]) {
  test(`final brokerage admin screenshots at ${width}px`, async ({ page }, info) => {
    test.setTimeout(100_000)
    const state = await setup(page, true)
    state.active = true
    await page.setViewportSize({ width, height: 940 })
    const shot = (file: string) => page.screenshot({ path: info.outputPath(`${file}.png`), fullPage: true, style: 'nextjs-portal { display: none }' })
    await page.goto('/broker/plans')
    await expect(page.getByText('Growth · $249.00/month')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Switch to Starter' })).toBeEnabled()
    await shot('plans-normal')
    state.smallPlan = true
    await page.reload()
    await expect(page.getByRole('button', { name: 'Too small for your team' })).toBeDisabled({ timeout: 20_000 })
    await shot('plans-too-small')
    await page.getByRole('button', { name: 'Request a quote' }).click()
    await expect(page.getByRole('button', { name: 'Request a quote' })).toBeDisabled()
    await expect(page.getByText('One request can be open at a time.')).toBeVisible()
    await expect(page.getByText('Dec 15, 2026')).toBeVisible()
    await shot('plans-quote-open')
    await page.getByRole('button', { name: 'Cancel at period end' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm cancellation' }).click()
    await expect(page.getByText('Cancels Jan 1, 2027')).toBeVisible()
    expect(state.writes.find(write => write.path.endsWith('/cancel'))?.body).toEqual({ expected_revision: 1 })
    await page.goto('/broker/settings')
    await expect(page.getByText('A company always needs at least one broker')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Test Owner', { exact: true }).last()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot('settings')
  })

  test(`brokerage agent screenshots at ${width}px`, async ({ page }, info) => {
    test.setTimeout(125_000)
    const state = await setup(page, true, true)
    await page.setViewportSize({ width, height: 940 })
    const shot = (file: string, fullPage = true) => page.screenshot({ path: info.outputPath(`${file}.png`), fullPage, style: 'nextjs-portal { display: none }' })
    await page.goto('/profile')
    await expect(page.getByText('Part of', { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Need more? Ask your broker, Sam Rivera.')).toBeVisible()
    await expect(page.getByText(/You still pay for Core/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Manage personal plan' })).toBeVisible()
    await shot('agent-profile-and-membership')
    await page.goto('/billing')
    await expect(page.getByRole('heading', { name: 'Brokerage plan · $0' })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Funded by QA Realty')).toBeVisible()
    await expect(page.getByText('7 of 10 properties')).toBeVisible()
    await shot('agent-billing')
    await page.goto('/manage-properties/stored-home')
    await expect(page.getByText('Read-only. This property is stored or awaiting a change by your brokerage.')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Edit property' })).toBeDisabled()
    await shot('agent-read-only')
    await page.getByRole('button', { name: 'More actions' }).click()
    const controls = page.getByRole('dialog', { name: 'Property actions' })
    await expect(controls.getByRole('button', { name: 'Delete' })).toBeDisabled()
    await expect(controls.getByRole('button', { name: 'Re-extract' })).toBeDisabled()
    await shot('agent-disabled-actions', false)
    state.pendingProperty = true
    await page.reload()
    await expect(page.getByText('Pending change', { exact: true }).filter({ visible: true }).last()).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Edit property' })).toBeDisabled()
    await shot('agent-pending-read-only')
    state.fullAllocation = true
    await page.goto('/manage-properties/add-properties')
    await expect(page.getByText('Your brokerage property allocation is full. Ask your broker for a larger allocation.')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Extract details — no slots available' })).toBeDisabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await shot('agent-allocation-full')
  })
}

test('first plan choice completes company onboarding and opens overview', async ({ page }) => {
  await setup(page, true)
  await page.goto('/broker/plans?onboarding=1')
  await expect(page.getByText(/3 · Choose plan/)).toHaveAttribute('aria-current', 'step')
  await page.getByRole('button', { name: 'Switch to Growth' }).click()
  await page.getByRole('button', { name: 'Confirm test activation' }).click()
  await expect(page).toHaveURL(/\/broker$/, { timeout: 20_000 })
})

test('non-members retain individual plans and regular property reads', async ({ page }) => {
  const state = await setup(page, true)
  state.member = false
  await page.goto('/profile')
  await expect(page.getByRole('button', { name: 'Upgrade plan' }).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Part of', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Brokerage plan · $0')).toHaveCount(0)
  const properties = page.waitForRequest(request => new URL(request.url()).pathname === '/api/property/my-properties')
  await page.goto('/manage-properties')
  expect(new URL((await properties).url()).searchParams.has('include_brokerage_locked')).toBe(false)
})
