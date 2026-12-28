import { expect, test, type Page } from '@playwright/test'

/** The read-only team views and the remove-and-reassign flow, on mocked brokerage data. */
type Home = { property_id: string; address: string; client_name: string; user_id: string; status: string; revision: number; last_contact_on: string | null; next_touchpoint: null | { title: string; on: string; overdue: boolean }; stored: null | { on: string; reason: string; agent_id: string } }

const home = (id: string, client: string, address: string, extra: Partial<Home> = {}): Home => ({
  property_id: id, client_name: client, address, user_id: 'james', status: 'active', revision: 1, last_contact_on: '2026-02-19',
  next_touchpoint: { title: 'Home anniversary', on: '2030-01-12', overdue: false }, stored: null, ...extra,
})
const touchpoints = {
  due: [{ item_id: 't1', on: '2026-12-20', status: 'due', title: 'Insurance renewal', property_id: 'a', address: '1120 Snell Isle Blvd', client_name: 'Susan Russo', user_id: 'james' }],
  overdue: [{ item_id: 't2', on: '2026-11-09', status: 'overdue', title: 'Home anniversary', property_id: 'b', address: '2210 W Kennedy Blvd', client_name: 'Nancy Ortiz', user_id: 'james' }],
  contacted: [{ item_id: 't3', on: '2026-12-03', status: 'contacted', title: 'Check-in', property_id: 'a', address: '1120 Snell Isle Blvd', client_name: 'Susan Russo', user_id: 'james', contacted_by: 'sarah' }],
}

async function setup(page: Page, homes: Home[]) {
  const state = { writes: [] as { path: string; body: Record<string, unknown> }[], removed: false, queries: [] as string[] }
  await page.addInitScript(() => { localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userId', 'broker'); localStorage.setItem('theme', 'light') })
  const agent = (user_id: string, name: string, property_limit: number, base = 0) => {
    const mine = homes.filter(item => item.user_id === user_id)
    const count = (status: string) => mine.filter(item => item.status === status).length
    return { user_id, name, email: `${user_id}@example.com`, role: 'agent', agent_seat: true, revision: 1, property_limit, active: !(state.removed && user_id === 'james'),
      active_properties: base + count('active'), pending_properties: count('broker_hold'), stored_properties: count('stored'), clients: base + count('active'), due_count: 1, overdue_count: 1, last_contact_on: null }
  }
  const team = () => [agent('james', 'James Wilson', 15), agent('sarah', 'Sarah Jones', 70, 58), agent('priya', 'Priya Nair', 40, 40)]
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname, query = url.searchParams
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = request.postData() ? request.postDataJSON() as Record<string, unknown> : {}
    if (request.method() !== 'GET') state.writes.push({ path, body })
    if (path.endsWith('/user/me')) return send({ user_id: 'broker', first_name: 'David', last_name: 'Citro' })
    if (path.endsWith('/brokerages/me')) return send({ membership: { brokerage_id: 'firm', name: 'Citro Group', role: 'broker', can_manage: true } })
    if (path.endsWith('/billing')) return send({ plans: [], subscription: { active: true, mode: 'stripe', plan: 'scale' }, quotes: [] })
    if (path.endsWith('/overview')) return send({ name: 'Citro Group', seat_limit: 50, seats_reserved: 40, property_limit: 1500, allocated_properties: 1480, active_properties: 100, stored_properties: 1, pending_properties: 0, billing_policy: 'brokerage_funded', clients: 90, active_agents: 38, pending_invitations: 2, due_count: 1, overdue_count: 1, check_ins: [] })
    if (path.endsWith('/touchpoints')) {
      const view = (query.get('view') ?? 'due') as keyof typeof touchpoints
      state.queries.push(url.search)
      return send({ month: '2026-12', view, counts: { due: 1, overdue: 1, contacted: 1 }, items: touchpoints[view], total: 1 })
    }
    if (path.endsWith('/removal-preview')) {
      const mine = homes.filter(item => item.user_id === 'james')
      return send({ user_id: 'james', revision: 1, properties: mine, total_properties: mine.length, pending_target_operations: [], can_remove: mine.every(item => item.status === 'stored') })
    }
    if (path.endsWith('/agents/james/remove')) { state.removed = true; return send({ removed: true }) }
    if (path.endsWith('/agents')) {
      const search = (query.get('search') ?? '').toLowerCase()
      const items = team().filter(item => item.name.toLowerCase().includes(search))
      return send({ items, total: items.length, invitations: [] })
    }
    if (path.includes('/agents/')) return send(team().find(item => path.endsWith(`/${item.user_id}`)) ?? { detail: { code: 'brokerage_not_found' } }, 200)
    if (path.endsWith('/properties')) {
      const items = homes.filter(item => (!query.get('state') || item.status === query.get('state')) && (!query.get('agent') || item.user_id === query.get('agent')))
      return send({ items, total: items.length })
    }
    if (path.endsWith('/operation-preview')) return send({ action: body.action, target_user_id: body.target_user_id, blockers: [], history_preserved: true,
      properties: homes.filter(item => (body.property_ids as string[]).includes(item.property_id)).map(item => ({ property_id: item.property_id, name: item.address, source_user_id: item.user_id, status: item.status, revision: item.revision })) })
    if (path.endsWith('/operations') && request.method() === 'POST') {
      for (const id of Object.keys(body.revisions as object)) { const item = homes.find(row => row.property_id === id)!; item.user_id = String(body.target_user_id); item.revision += 2 }
      return send({ operation_id: 'op', action: body.action, state: 'completed', property_ids: Object.keys(body.revisions as object), target_user_id: body.target_user_id, blockers: [], created_at: '2026-12-15' })
    }
    return send({ items: [] })
  })
  return state
}

test('touchpoints are filterable and read only', async ({ page }, info) => {
  const state = await setup(page, [])
  await page.goto('/broker/touchpoints')
  await expect(page.getByRole('row', { name: /Susan Russo/ })).toContainText('Insurance renewal', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Overdue 1' }).click()
  await expect(page).toHaveURL(/view=overdue/)
  await expect(page.getByRole('row', { name: /Nancy Ortiz/ })).toContainText('Overdue')
  await page.getByRole('button', { name: 'Contacted this month 1' }).click()
  await expect(page.getByText('Contacted by Sarah Jones')).toBeVisible()
  await page.getByRole('combobox', { name: 'Assigned agent' }).selectOption('sarah')
  await page.getByRole('searchbox', { name: 'Search client or address' }).fill('susan')
  await expect.poll(() => state.queries.at(-1)).toContain('agent=sarah&search=susan')
  await page.screenshot({ path: info.outputPath('touchpoints.png'), fullPage: true })
  await expect(page.getByRole('button', { name: /send|copy|nudge/i })).toHaveCount(0)
  expect(state.writes).toEqual([])
})

test('an agent desk shows their work without any way to act as them', async ({ page }, info) => {
  const state = await setup(page, [home('a', 'Susan Russo', '1120 Snell Isle Blvd'), home('b', 'Nancy Ortiz', '2210 W Kennedy Blvd')])
  await page.goto('/broker/agents/james')
  await expect(page.getByRole('heading', { name: 'James Wilson’s desk' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Read only', { exact: true })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Active properties' })).toHaveAttribute('aria-valuetext', '2 of 15')
  await expect(page.getByRole('row', { name: /Nancy Ortiz/ }).first()).toContainText('Overdue')
  await expect(page.getByRole('link', { name: 'View all clients' })).toHaveAttribute('href', '/broker/properties?agent=james')
  await page.screenshot({ path: info.outputPath('desk.png'), fullPage: true })
  expect(state.writes).toEqual([])
})

for (const width of [1440, 390]) test(`search, reassign every client by hand, then remove the agent at ${width}px`, async ({ page }, info) => {
  test.setTimeout(90_000)
  const homes = [home('a', 'Susan Russo', '1120 Snell Isle Blvd', { next_touchpoint: { title: 'Home anniversary', on: '2020-01-12', overdue: true } }),
    home('b', 'Nancy Ortiz', '2210 W Kennedy Blvd'), home('c', 'Marcus Bell', '2719 W Palm Dr', { status: 'stored', next_touchpoint: null, stored: { on: '2026-08-11T00:00:00', reason: 'Client moved out of state', agent_id: 'james' } })]
  const state = await setup(page, homes)
  await page.setViewportSize({ width, height: 940 })
  const capture = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true, style: 'nextjs-portal { display: none }' })
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

  await page.goto('/broker/agents')
  await expect(page.getByRole('row', { name: /Priya Nair/ })).toBeVisible({ timeout: 20_000 })
  await fits()
  await capture('agents')
  await page.getByRole('searchbox', { name: 'Search agents by name or email' }).fill('wilson')
  await expect(page.getByRole('row', { name: /Priya Nair/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Remove and reassign James Wilson' }).click()

  await expect(page.getByRole('heading', { name: 'Reassign James Wilson’s clients' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Remove from team' })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Select 1120 Snell Isle Blvd' }).check()
  await page.getByRole('checkbox', { name: 'Select 2210 W Kennedy Blvd' }).check()
  await page.getByRole('checkbox', { name: 'Select 2719 W Palm Dr' }).check()
  await expect(page.getByText('Select active or stored properties, not both.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reassign 3', exact: true })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Select 2719 W Palm Dr' }).uncheck()
  await fits()
  await capture('reassign')
  await page.getByRole('button', { name: 'Reassign 2', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Reassign 2 properties' })
  await expect(dialog.getByRole('radio', { name: 'James Wilson' })).toHaveCount(0)
  await expect(dialog.getByRole('radio', { name: 'Priya Nair' })).toBeDisabled()
  await dialog.getByRole('radio', { name: 'Sarah Jones' }).check()
  await expect(dialog.getByText('Reminders already past their date are retired for 1 property and will not be sent later.')).toBeVisible()
  await dialog.getByLabel('Reason').fill('James is leaving the brokerage')
  await page.screenshot({ path: info.outputPath('dialog.png') })
  await dialog.getByRole('button', { name: 'Move 2 properties to Sarah Jones' }).click()

  await expect(page.getByRole('heading', { name: 'James Wilson has no active clients' })).toBeVisible()
  await capture('ready-to-remove')
  await page.getByRole('button', { name: 'Remove James Wilson from team' }).click()
  const removal = page.getByRole('dialog', { name: 'Remove James Wilson?' })
  await expect(removal).toContainText('Marcus Bell')
  expect(state.writes.some(item => item.path.endsWith('/remove'))).toBe(false)
  await removal.getByRole('button', { name: 'Remove agent' }).click()
  await expect(page).toHaveURL(/\/broker\/agents$/)
  await expect(page.getByRole('row', { name: /James Wilson/ })).toContainText('Removed')
})

test('stored clients show why and when, and can be reactivated', async ({ page }, info) => {
  await setup(page, [home('c', 'Marcus Bell', '2719 W Palm Dr', { user_id: 'broker', status: 'stored', stored: { on: '2026-08-11T00:00:00', reason: 'Client moved out of state', agent_id: 'james' } })])
  await page.goto('/broker/properties?state=stored')
  const row = page.getByRole('row', { name: /Marcus Bell/ })
  await expect(row).toContainText('James Wilson', { timeout: 20_000 })
  await expect(row).toContainText('Aug 11, 2026')
  await expect(row).toContainText('Client moved out of state')
  await row.getByRole('checkbox').check()
  await expect(page.getByRole('button', { name: 'Store 1' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reassign 1' })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('stored.png'), fullPage: true })
  await page.getByRole('button', { name: 'Reactivate 1' }).click()
  await page.getByRole('radio', { name: 'Sarah Jones' }).check()
  await page.getByLabel('Reason').fill('Client is back')
  await expect(page.getByRole('button', { name: 'Reactivate 1 property for Sarah Jones' })).toBeEnabled()
})
