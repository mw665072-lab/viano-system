import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page, role = 'broker', brokerHasSeat = false) {
  const state = { role, revision: 1, status: 'active', owner: 'agent', conflict: false, pending: false,
    enrolled: false, writes: [] as { path: string; body: Record<string, unknown> }[], invited: false }
  const agents = [
    { user_id: 'broker', name: 'Broker Owner', email: 'broker@example.com', role: 'broker', active: true, agent_seat: false, revision: 1, property_limit: 0, active_properties: 0, stored_properties: 0, pending_properties: 0, clients: 0, due_count: 0, overdue_count: 0, last_contact_on: null },
    { user_id: 'agent', name: 'Agent One', email: 'agent@example.com', role: 'agent', active: true, agent_seat: true, revision: 1, property_limit: 2, active_properties: 1, stored_properties: 0, pending_properties: 0, clients: 0, due_count: 0, overdue_count: 0, last_contact_on: null },
    { user_id: 'target', name: 'Agent Two', email: 'target@example.com', role: 'agent', active: true, agent_seat: true, revision: 1, property_limit: 2, active_properties: 0, stored_properties: 0, pending_properties: 0, clients: 0, due_count: 0, overdue_count: 0, last_contact_on: null },
  ]
  await page.addInitScript(() => { localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userId', 'test-user'); localStorage.setItem('userName', 'Test User') })
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (!path.startsWith('/api/')) return url.origin === new URL(test.info().project.use.baseURL!).origin ? route.continue() : route.abort()
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = req.postData() ? req.postDataJSON() as Record<string, unknown> : {}
    expect(req.headers().authorization).toBe('Bearer test-token')
    if (req.method() !== 'GET') state.writes.push({ path, body })
    const home = { property_id: 'home', name: 'Client Home', address: '1 Main Street', client_name: 'Client', user_id: state.owner, status: state.status, revision: state.revision }
    if (path === '/api/auth/user/me') return send({ id: 'test-user', first_name: 'Test', last_name: 'User', sms_consent: false })
    if (path === '/api/billing/status') return send({ has_subscription: false, capabilities: {} })
    if (path === '/api/brokerages/me') return send({ membership: state.role === 'none' ? null : { brokerage_id: 'firm', name: 'Harbor Realty', role: state.role, can_manage: state.role === 'broker', agent_seat: state.role === 'agent' || brokerHasSeat, property_limit: 2 } })
    if (path === '/api/brokerages/firm/overview') return send({ name: 'Harbor Realty', seat_limit: 5, seats_reserved: 2, property_limit: 10, allocated_properties: 4, active_properties: 1, stored_properties: 0, pending_properties: 0, billing_policy: 'individual_subscriptions', clients: 1, active_agents: 2, pending_invitations: 0, due_count: 0, overdue_count: 0, check_ins: [] })
    if (path === '/api/brokerages/firm/billing') return send({ test_mode: true, plans: [], subscription: { plan: 'test', active: true, mode: 'test', status: 'active', monthly_price_cents: 0, current_period_end: null, cancel_at_period_end: false, revision: 1 }, quotes: [] })
    if (path === '/api/brokerages/firm/agents') return send({ items: agents, invitations: state.invited ? [{ invitation_id: 'inv', email: 'new@example.com', expires_at: '2026-12-07', property_limit: 1 }] : [] })
    if (path === '/api/brokerages/firm/invitations') { state.invited = true; return send({ token: 'invitation-token-123456789', expires_at: '2026-12-07' }) }
    if (path === '/api/brokerages/firm/invitations/inv/revoke') { state.invited = false; return send({ status: 'revoked' }) }
    if (path === '/api/brokerages/invitations/preview') return send({ name: 'Harbor Realty', email: 'agent@example.com', property_limit: 2 })
    if (path === '/api/brokerages/invitations/accept') return send({ membership: { brokerage_id: 'firm' } })
    if (path === '/api/brokerages/firm/enrollment-candidates') return send({ items: state.enrolled ? [] : [{ property_id: 'personal', name: 'Personal Home', address: '2 Main Street' }] })
    if (path === '/api/brokerages/firm/property-enrollments') { state.enrolled = true; return send({ enrolled: 1 }) }
    if (path === '/api/brokerages/firm/properties') return send({ items: [home], total: 1 })
    if (path === '/api/brokerages/firm/properties/home') return send({ ...home, read_only: true, documents: [], systems: [], improvements: [], interests: [], contacts: [{ actor_id: 'original-agent', date: '2026-11-01', title: 'Home check-in' }], history: [] })
    if (path === '/api/brokerages/firm/operation-preview') return send({ action: body.action, target_user_id: body.target_user_id, properties: [{ ...home, source_user_id: state.owner }], blockers: [], history_preserved: true })
    if (path === '/api/brokerages/firm/operations' && req.method() === 'POST') {
      if (state.conflict) return send({ detail: { code: 'revision_conflict', message: 'The property changed. Review a fresh preview.' } }, 409)
      state.status = state.pending ? 'broker_hold' : body.action === 'store' ? 'stored' : 'active'; state.revision += 2
      if (body.target_user_id && !state.pending) state.owner = String(body.target_user_id)
      return send({ operation_id: 'op', state: state.pending ? 'pending' : 'completed', blockers: [], property_ids: ['home'], action: body.action })
    }
    if (path === '/api/brokerages/firm/operations') return send({ items: state.pending ? [{ operation_id: 'op', action: 'reassign', state: 'pending', property_ids: ['home'], source_user_ids: ['agent'], target_user_id: 'target', blockers: [{ code: 'delivery_cleanup_pending', count: 1 }], created_at: '2026-11-30' }] : [] })
    if (path === '/api/brokerages/firm/audit') return send({ items: [] })
    return send({ detail: `Unexpected API ${path}` }, 404)
  })
  return state
}

test('broker overview and property history are read only', async ({ page }, testInfo) => {
  const state = await setup(page)
  await page.goto('/broker')
  await expect(page.getByRole('heading', { name: 'Team overview', exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('broker-desktop.png'), fullPage: true })
  await page.getByRole('link', { name: 'Clients', exact: true }).click()
  await page.getByRole('link', { name: 'View 1 Main Street', exact: true }).click()
  await expect(page).toHaveURL(/\/broker\/properties\/home$/, { timeout: 20_000 })
  await expect(page.getByText('Read only', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Home check-in')).toBeVisible()
  expect(state.writes).toEqual([])
})

test('invitation reserves a seat and produces a link for manual sharing', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/broker/agents')
  await page.getByRole('link', { name: 'Invite agent' }).click()
  await page.getByLabel('Email', { exact: true }).fill('new@example.com')
  await page.getByLabel('Property allocation', { exact: true }).fill('1')
  await page.getByRole('button', { name: 'Create invite' }).click()
  await expect(page.getByLabel('Invitation link', { exact: true })).toHaveValue(/\/broker\/invitation\?token=/)
  expect(state.writes).toHaveLength(1)
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Revoke', exact: true }).click()
  await page.getByRole('button', { name: 'Revoke invitation' }).click()
  await expect(page.getByText('No pending invitations.')).toBeVisible()
})

test('invitation acceptance requires reviewing brokerage identity', async ({ page }) => {
  const state = await setup(page, 'none')
  await page.goto('/broker/invitation#token=invitation-token-123456789')
  await expect(page.getByText('Harbor Realty', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Accept and join' }).click()
  await expect(page.getByText("You've joined Harbor Realty.")).toBeVisible()
  expect(state.writes.map(w => w.path)).toEqual(['/api/brokerages/invitations/preview', '/api/brokerages/invitations/accept'])
  expect(page.url()).not.toContain('token=')
})

test('enrollment requires consent and non-managers cannot open the portfolio', async ({ page }) => {
  const state = await setup(page, 'broker', true)
  await page.goto('/broker/properties')
  await page.getByText('Enroll your personal properties', { exact: true }).click()
  await page.getByLabel('Personal Home · 2 Main Street').check()
  await expect(page.getByRole('button', { name: 'Enroll selected properties' })).toBeDisabled()
  await page.getByLabel(/I agree to enroll/).check()
  await page.getByRole('button', { name: 'Enroll selected properties' }).click()
  await expect(page.getByText('No eligible personal properties.')).toBeVisible()
  expect(state.writes[0].body).toEqual({ property_ids: ['personal'], consent: true })
  state.role = 'agent'
  await page.reload()
  await expect(page).toHaveURL(/\/broker\/login\?access=denied$/)
  await expect(page.getByRole('link', { name: 'Agents', exact: true })).toHaveCount(0)
})

test('reassignment previews exact properties and preserves edits after a conflict', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/broker/properties')
  await page.getByLabel('Select 1 Main Street').check()
  await page.getByRole('button', { name: 'Reassign 1', exact: true }).click()
  await page.getByRole('radio', { name: 'Agent Two' }).check()
  await page.getByRole('textbox', { name: 'Reason', exact: true }).fill('Agent is moving to a different team.')
  state.conflict = true
  await page.getByRole('button', { name: 'Move 1 property to Agent Two' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'This record changed' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Reason', exact: true })).toHaveValue('Agent is moving to a different team.')
  expect(state.writes.at(-1)?.body.revisions).toEqual({ home: 1 })
  expect(state.writes.at(-1)?.body.idempotency_key).toBeTruthy()
})

test('pending delivery cleanup is visible and mobile layout fits', async ({ page }, testInfo) => {
  const state = await setup(page); state.pending = true
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/broker/activity')
  await expect(page.getByText('Scheduled messages awaiting cancellation (1)', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Check now' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('broker-mobile.png'), fullPage: true })
  expect(state.writes).toEqual([])
})

test('users without membership see the brokerage login', async ({ page }) => {
  await setup(page, 'none')
  await page.goto('/broker')
  await expect(page).toHaveURL(/\/broker\/login\?access=denied$/)
  await expect(page.getByRole('link', { name: 'Agents', exact: true })).toHaveCount(0)
})
