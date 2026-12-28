import { expect, test, type Page } from '@playwright/test'

const properties = Array.from({ length: 4 }, (_, index) => ({
  property_id: `home-${index}`, name: ['Bayview Cottage', 'Palm House', 'Oak Terrace', 'Lake House'][index],
  address: `${120 + index * 17} Bayshore Drive`, location: 'Tampa, FL', client_name: ['Jamie Rivera', 'Casey Diaz', 'Alex Park', 'Robin Ortiz'][index],
  user_id: 'maya', status: index === 3 ? 'broker_hold' : 'active', revision: 1,
}))
const agents = [
  { user_id: 'maya', name: 'Maya Torres', role: 'agent', active: true, agent_seat: true, active_properties: 7, pending_properties: 1, stored_properties: 2, property_limit: 18, clients: 7, due_count: 2, overdue_count: 0, last_contact_on: null },
  { user_id: 'lee', name: 'Lee Jordan', role: 'agent', active: true, agent_seat: true, active_properties: 3, pending_properties: 1, stored_properties: 0, property_limit: 14, clients: 3, due_count: 0, overdue_count: 0, last_contact_on: null },
]
const blockers = [{ code: 'delivery_cleanup_pending', count: 2 }, { code: 'onboarding_in_progress', count: 1 }]
const operation = { operation_id: 'op1', action: 'reassign', state: 'pending', property_ids: ['home-0', 'home-1', 'home-2'], source_user_ids: ['maya'], target_user_id: 'lee', created_at: '2026-12-14T09:10:00Z', blockers }
const history = [
  { event_id: 'e1', action: 'reassign', actor_id: 'maya', created_at: '2026-12-14T09:10:00Z', details: { reason: 'Even out the winter portfolio.' } },
  { event_id: 'e2', action: 'allocation', actor_id: 'lee', created_at: '2026-12-13T09:10:00Z', details: { property_limit: 14 } },
  { event_id: 'e3', action: 'future_internal_event', actor_id: 'lee', created_at: '2026-12-12T09:10:00Z', details: {} },
]

async function setup(page: Page, allProperties = properties) {
  const state = { revision: 1, pending: true, capacity: false, writes: [] as Array<{ path: string; body: Record<string, unknown> }> }
  await page.addInitScript(() => {
    localStorage.setItem('authToken', 'test-token')
    localStorage.setItem('userId', 'broker')
    localStorage.setItem('theme', 'light')
  })
  await page.route('**/api/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const query = url.searchParams
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = request.postData() ? request.postDataJSON() as Record<string, unknown> : {}
    if (request.method() !== 'GET') state.writes.push({ path, body })
    if (path.endsWith('/brokerages/me')) return send({ membership: { brokerage_id: 'firm', name: 'Pinnacle Realty', role: 'broker', can_manage: true } })
    if (path.endsWith('/user/me')) return send({ user_id: 'broker', first_name: 'Sam', last_name: 'Rivera', email: 'sam@example.com' })
    if (path.endsWith('/billing')) return send({ plans: [{ slug: 'growth', name: 'Growth' }], subscription: { active: true, mode: 'test', plan: 'growth' } })
    if (path.endsWith('/agents')) return send({ items: agents, invitations: [] })
    if (path.endsWith('/properties')) {
      const filtered = allProperties.filter(row => (!query.has('state') || row.status === query.get('state')) &&
        (!query.has('agent') || row.user_id === query.get('agent')) &&
        (!query.has('search') || `${row.name} ${row.address}`.toLowerCase().includes(query.get('search')!.toLowerCase())))
      const offset = Number(query.get('offset'))
      return send({ items: filtered.slice(offset, offset + Number(query.get('limit'))), total: filtered.length })
    }
    if (path.endsWith('/properties/home-0')) return send({
      ...properties[0], read_only: true,
      systems: [{ system_id: 'ac', system_type: 'hvac', mfg_year: 2018, installed_year: 2019, age_at_inspection: 6 }],
      documents: [{ document_id: 'doc-1', name: 'Home inspection', type: 'Inspection report' }],
      contacts: [{ title: 'Winter check-in', date: '2026-12-05', actor_id: 'maya' }],
      improvements: [{ category: 'Roof', work_type: 'Replacement', installed_year: 2024 }],
      interests: [{ label: 'Energy efficiency' }], history,
    })
    if (path.endsWith('/documents/doc-1/link')) return send({ url: 'https://documents.example.com/report', expires_in: 60 })
    if (path.endsWith('/operation-preview')) {
      if (state.capacity) return send({ detail: { code: 'agent_property_limit_reached' } }, 409)
      return send({ action: body.action, target_user_id: body.target_user_id, history_preserved: true, blockers,
        properties: allProperties.filter(row => (body.property_ids as string[]).includes(row.property_id)).map(row => ({
          property_id: row.property_id, name: row.name, status: row.status, source_user_id: row.user_id, revision: state.revision,
        })) })
    }
    if (path.endsWith('/operations/op1/retry')) {
      state.pending = false
      return send({ ...operation, state: 'completed', blockers: [] })
    }
    if (path.endsWith('/operations') && request.method() === 'POST') {
      if (state.revision === 1) { state.revision = 2; return send({ detail: { code: 'revision_conflict' } }, 409) }
      return send(operation)
    }
    if (path.endsWith('/operations')) return send({ items: [state.pending ? operation : { ...operation, state: 'completed', blockers: [] }] })
    if (path.endsWith('/audit')) return send({ items: history })
    return send({ items: [] })
  })
  return state
}

for (const width of [1440, 390]) test(`portfolio screens at ${width}px`, async ({ page }, info) => {
  test.setTimeout(150_000)
  const state = await setup(page)
  await page.setViewportSize({ width, height: 940 })
  const capture = (name: string, fullPage = true) => page.screenshot({ path: info.outputPath(`${name}.png`), fullPage, style: 'nextjs-portal { display: none }' })

  await page.goto('/broker/properties')
  await expect(page.getByRole('button', { name: 'All 4' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('checkbox', { name: 'Select 171 Bayshore Drive' })).toBeDisabled()
  for (const row of properties.slice(0, 3)) await page.getByRole('checkbox', { name: `Select ${row.address}` }).check()
  await expect(page.getByText('3 selected', { exact: true })).toBeVisible()
  if (width === 390) await page.evaluate(() => window.scrollTo(0, 0))
  await capture('properties-selected', false)

  await page.getByRole('button', { name: 'Reassign 3', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Reassign 3 properties' })
  await dialog.getByRole('radio', { name: 'Lee Jordan' }).check()
  await expect(dialog.getByText('Will wait for 3 things to finish')).toBeVisible()
  await expect(dialog.getByText('Documents, systems and contact history move with each client.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Move 3 properties to Lee Jordan' })).toBeDisabled()
  await dialog.getByLabel('Reason').fill('Even out the winter portfolio and make room for upcoming client appointments.')
  await expect(dialog.getByRole('button', { name: 'Move 3 properties to Lee Jordan' })).toBeEnabled()
  await dialog.getByText('Will wait for 3 things to finish').scrollIntoViewIfNeeded()
  await capture('reassign-preview', false)
  await dialog.getByRole('button', { name: 'Move 3 properties to Lee Jordan' }).click()
  await expect(dialog.getByText('This record changed. Refresh it and review a new preview before confirming.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Move 3 properties to Lee Jordan' })).toBeDisabled()
  await capture('revision-conflict', false)
  await dialog.getByRole('button', { name: 'Refresh preview' }).click()
  await dialog.getByRole('button', { name: 'Move 3 properties to Lee Jordan' }).click()
  await expect(page.getByText('Started. Waiting on Scheduled messages awaiting cancellation.')).toBeVisible()
  expect(state.writes.filter(item => item.path.endsWith('/operations')).map(item => item.body.revisions)).toEqual([
    { 'home-0': 1, 'home-1': 1, 'home-2': 1 }, { 'home-0': 2, 'home-1': 2, 'home-2': 2 },
  ])

  await page.goto('/broker/properties/home-0')
  await expect(page.getByRole('heading', { name: '120 Bayshore Drive' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Jamie Rivera, Tampa, FL. Assigned to Maya Torres.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Contact history' })).toBeVisible()
  await expect(page.locator('tr', { hasText: 'HVAC' })).toContainText(/2018\s*2019\s*6 years/)
  await capture('property-detail')
  await page.context().route('https://documents.example.com/report', route => route.fulfill({ body: 'Inspection report' }))
  const [documentTab] = await Promise.all([
    page.context().waitForEvent('page'),
    page.getByRole('button', { name: 'Open Home inspection' }).click(),
  ])
  await documentTab.waitForURL('https://documents.example.com/report')
  await documentTab.close()

  // The old addresses still work.
  await page.goto('/broker/operations')
  await expect(page).toHaveURL(/\/broker\/activity$/, { timeout: 20_000 })
  const pending = page.getByRole('region', { name: 'Pending changes' })
  await expect(pending).toContainText('Move 3 properties to Lee Jordan', { timeout: 20_000 })
  await expect(pending).toContainText('From Maya Torres')
  await capture('activity')
  await pending.getByRole('button', { name: 'Check now' }).click()
  await expect(pending.getByText('Done. The change is complete.')).toBeVisible()
  await expect(pending.getByText('Nothing is waiting.')).toBeVisible()
  await expect(page.getByLabel('1 pending operations')).toHaveCount(0)
  await expect(page.getByText('Updated the brokerage')).toBeVisible()
  await expect(page.getByText('Even out the winter portfolio.')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await capture('activity-settled')
})

test('URL filters, debounced search and the cross-page selection limit', async ({ page }) => {
  const many = Array.from({ length: 110 }, (_, index) => ({ ...properties[0], property_id: `row-${index}`, address: `${index} Test Street` }))
  const state = await setup(page, many)
  await page.goto('/broker/properties?state=active&agent=maya')
  await expect(page.getByRole('button', { name: 'Active 110' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('combobox', { name: 'Assigned agent' })).toHaveValue('maya')
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText(`Page ${i + 1}`, { exact: true })).toBeVisible()
    const selectPage = page.getByRole('checkbox', { name: 'Select current page' })
    if (i < 2) {
      await selectPage.check()
      await page.getByRole('button', { name: 'Next', exact: true }).click()
    } else {
      await selectPage.click()
    }
  }
  await expect(page.getByText('100 selected', { exact: true })).toBeVisible()
  await expect(page.getByText('You can select up to 100 at a time', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search client or address' }).fill('109 Test')
  await expect(page).toHaveURL(/q=109\+Test/)
  await expect(page.getByRole('checkbox', { name: 'Select 109 Test Street' })).toBeVisible()
  await page.getByRole('checkbox', { name: 'Select 109 Test Street' }).check()
  await page.getByRole('button', { name: 'Reassign 1', exact: true }).click()
  state.capacity = true
  await page.getByRole('radio', { name: 'Lee Jordan' }).check()
  await expect(page.getByText('Target agent’s allocation is full')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Move 1 property to Lee Jordan' })).toBeDisabled()
})
