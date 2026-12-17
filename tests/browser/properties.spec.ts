import { test, expect, type Page } from '@playwright/test';
const now = new Date('2026-12-12T10:00:00');
const properties = Array.from({ length: 10 }, (_, i) => ({ property_id: `p${i}`, property_name: `${i + 12} Harbor Way`, address: `${i + 12} Harbor Way`, location: 'Tampa, FL', client_name: ['Jane Cooper', 'Marcus Reed', 'Priya Shah', 'Tom Alvarez', 'Dana Lee', 'Alex Morgan', 'Sam Parker', 'Taylor Green', 'Casey Brown', 'Robin White'][i], city: 'Tampa', state: i === 2 ? 'CA' : 'FL', zip_code: '33602', inspection_date: '2026-11-15', created_at: '2026-12-01T12:00:00Z', user_id: 'test-agent', is_draft: i === 3 }));
const systems = [{ system_id: 's1', system_type: 'hvac', name: 'Unit 1', brand: 'Carrier', current_age: 15, age_at_inspection: 15, lifespan_min: 12, lifespan_max: 18, percentage_used: 125, age_unknown: false, mfg_year: 2011, replacement_history: [], lifecycle_status: 'critical' }, { system_id: 's2', system_type: 'water_heater', name: null, brand: 'Rheem', current_age: 9, age_at_inspection: 9, lifespan_min: 12, lifespan_max: 15, percentage_used: 75, age_unknown: false, mfg_year: 2017, replacement_history: [] }];
const item = { item_id: 'm1', property_id: 'p0', address: '12 Harbor Way', homeowner: 'Jane Cooper', outreach_on: '2026-12-14', kind: 'system_alert', title: 'Plan ahead for the HVAC replacement', trigger: null, priority: 2, reason: 'The HVAC is past its typical lifespan. Help Jane plan a replacement before an unexpected repair.', overdue: false, new: false };
async function setup(page: Page, theme: string) {
  await page.clock.setFixedTime(now);
  await page.addInitScript(t => { localStorage.setItem('userId', 'test-agent'); localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userName', 'David Citro'); localStorage.setItem('theme', t); }, theme);
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url()), path = url.pathname;
    const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === '/api/auth/user/me')
      return send({ id: 'test-agent', first_name: 'David', last_name: 'Citro', sms_consent: true, capabilities: { paid: true, features: { property_valuation: { allowed: true }, permit_verification: { allowed: true } } } });
    if (path === '/api/billing/status')
      return send({ funding_source: 'individual', has_subscription: true, plan: 'core', plan_name: 'Core', property_limit: 25, total_properties: 10, capabilities: {} });
    if (path === '/api/brokerages/me')
      return send({ membership: null });
    if (path === '/api/property/bulk-upload/quota')
      return send({ current_count: 10, max_allowed: 25, remaining: 15, can_bulk_upload: true });
    if (path === '/api/property/my-properties')
      return send(properties);
    if (path === '/api/process/my-processes')
      return send(properties.map(p => ({ property_id: p.property_id, process_id: `proc-${p.property_id}`, status: 'completed', progress: 100, process_start: '2026-12-01T12:00:00Z' })));
    if (path === '/api/property/cma')
      return send(properties.map(p => ({ property_id: p.property_id, price: 504758, low: 449000, high: 561000, formatted: '$449K – $561K', valued_at: '2026-12-06T12:00:00Z' })));
    if (path === '/api/property/requiring-action')
      return send([{ property_id: 'p0', flagged_systems: [{ percentage_used: 125, timeframe: 'Overdue' }] }]);
    if (path === '/api/property/upcoming-touchpoints')
      return send({ count: 1, touchpoints: [{ property_id: 'p0', message_id: 'm1', scheduled_for: '2026-12-14T12:00:00Z', alert_type: item.title, trigger: item.reason }] });
    if (path === '/api/property/opportunities')
      return send({ properties: [{ property_id: 'p1', appreciation_amount: 7900 }], total_opportunities: 1 });
    if (path === '/api/outreach')
      return send({ month: '2026-12', pending_update_count: 1, properties: [], items: [item], overdue_items: [] });
    if (path === '/api/outreach/contacted')
      return send({ count: 0, items: [] });
    if (path.startsWith('/api/outreach/properties/'))
      return send({ month: url.searchParams.get('month') || '2026-12', property_id: path.split('/').pop(), items: path.endsWith('/p0') && !url.searchParams.has('month') ? [item] : [] });
    if (path.startsWith('/api/process/messages/'))
      return send([]);
    if (path.endsWith('/systems'))
      return send(path.includes('/p0/') ? systems : []);
    if (path.endsWith('/verification-status'))
      return send({ property_id: 'p0', reason: 'too_new', latest_request: null, eligible: false, open_review_count: 0 });
    if (path.endsWith('/verification-refresh'))
      return send({ request_id: null, state: 'skipped', reason: 'too_new' });
    if (path.endsWith('/verifications'))
      return send([]);
    if (path.startsWith('/api/documents/property/'))
      return send([{ doc_id: 'd1', doc_type: 'home_inspection', doc_url: 'https://example.com/inspection.pdf', created_at: '2026-12-01T12:00:00Z' }]);
    if (/^\/api\/property\/my-properties\/p\d+$/.test(path))
      return send(properties.find(p => path.endsWith('/' + p.property_id)));
    return send({ detail: 'Fixture endpoint not available' }, 404);
  });
}
async function fullMobile(page: Page, path: string) {
  const extra = await page.evaluate(() => { const m = document.querySelector('main')!; return m.scrollHeight - m.clientHeight; });
  await page.setViewportSize({ width: 390, height: 844 + Math.max(0, extra) });
  await page.screenshot({ path });
  await page.setViewportSize({ width: 390, height: 844 });
}
test('long Systems tab scrolls internally with property context fixed', async ({page}, info) => {
  await setup(page, 'light');
  await page.setViewportSize({width:1914,height:906});
  await page.route('**/api/property/my-properties/p0/systems', route => route.fulfill({json: Array.from({length:12},(_,i) => ({...systems[0], system_id:`long-${i}`, name:`Unit ${i+1}`, mfg_year:null, current_age:2.2, lifecycle_status:'within_lifespan'}))}));
  await page.goto('/properties?id=p0');
  await expect(page.locator('.property-tabs-row').getByRole('button',{name:'+ Add system',exact:true})).toHaveCount(0);
  await page.getByRole('tab',{name:/Systems/}).click();
  await expect(page.getByRole('button',{name:'Add default systems',exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'SYSTEMS',exact:true})).toHaveCount(0);
  await expect(page.locator('.property-tabs-row').getByRole('button',{name:'+ Add system',exact:true})).toBeVisible();
  await expect(page.locator('.systems-row')).toHaveCount(12);
  await expect(page.getByText(/Install year not found/)).toHaveCount(0);
  const main = page.locator('main');
  const panel = page.getByRole('tabpanel');
  await panel.evaluate(el => {el.scrollTop = el.scrollHeight;});
  await expect.poll(() => panel.evaluate(el => el.scrollTop)).toBeGreaterThan(500);
  expect(await main.evaluate(el => el.scrollTop)).toBe(0);
  expect(await main.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(page.getByRole('heading',{name:'Jane Cooper',exact:true})).toBeInViewport();
  await expect(page.getByRole('tab',{name:/Systems/})).toBeInViewport();
  const clients = page.getByRole('region',{name:'Clients',exact:true});
  await expect(clients.getByRole('textbox')).toBeInViewport();
  await expect(clients.getByRole('button',{name:'Next',exact:true})).toBeInViewport();
  await expect(clients.getByRole('link').filter({hasText:'Jane Cooper'}).filter({visible:true})).toBeInViewport();
  const bounds = await clients.boundingBox();
  expect(bounds!.height).toBeLessThan(750);
  await page.addStyleTag({content:'nextjs-portal {display:none!important}'});
  await page.screenshot({path:info.outputPath('systems-scrolled-desktop.png')});
  await clients.getByRole('link').filter({hasText:'Marcus Reed'}).filter({visible:true}).click();
  await expect(page.getByText('No systems recorded yet')).toBeVisible();
});
test('documents with missing or repeated IDs render without key warnings', async ({page}) => {
  await setup(page, 'light');
  const errors: string[] = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const document = {doc_type:'home_inspection',doc_url:'https://example.com/report.pdf',created_at:'2026-12-01'};
  await page.route('**/api/documents/property/p0', route => route.fulfill({json:[document,document,{...document,doc_id:'repeated'},{...document,doc_id:'repeated'}]}));
  await page.goto('/properties/p0');
  await page.getByRole('tab',{name:'Documents',exact:true}).click();
  await expect(page.getByRole('tabpanel').getByRole('link',{name:'Open',exact:true})).toHaveCount(4);
  await page.getByRole('tab',{name:'Overview',exact:true}).click();
  await page.getByRole('tab',{name:'Documents',exact:true}).click();
  await expect(page.getByRole('tabpanel').getByRole('link',{name:'Open',exact:true})).toHaveCount(4);
  expect(errors.filter(error => /unique.*key|same key/i.test(error))).toEqual([]);
});
test('all property tabs scroll inside the detail panel', async ({page}) => {
  await setup(page, 'light');
  await page.setViewportSize({width:1440,height:800});
  await page.route('**/api/documents/property/p0', route => route.fulfill({json:Array.from({length:20},(_,i) => ({doc_id:`d${i}`,doc_type:'home_inspection',doc_url:'https://example.com/report.pdf',created_at:'2026-12-01'}))}));
  await page.route('**/api/outreach/properties/p0**', route => route.fulfill({json:{month:'2026-12',property_id:'p0',items:Array.from({length:20},(_,i)=>({...item,item_id:`m${i}`}))}}));
  await page.goto('/properties?id=p0');
  for (const name of ['Overview', 'Systems', 'Messages', 'Documents']) {
    await page.getByRole('tab',{name:new RegExp(`^${name}`)}).click();
    const panel = page.getByRole('tabpanel');
    await expect(panel).toHaveCSS('overflow-y','auto');
    await expect.poll(() => panel.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    await panel.evaluate(el => {el.scrollTop = el.scrollHeight;});
    expect(await panel.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect(await page.locator('main').evaluate(el => el.scrollTop)).toBe(0);
    await expect(page.getByRole('heading',{name:'Jane Cooper',exact:true})).toBeInViewport();
    await expect(page.getByRole('tab',{name:new RegExp(`^${name}`)})).toBeInViewport();
  }
  await page.getByRole('tab',{name:'Overview',exact:true}).click();
  expect(await page.getByRole('tabpanel').evaluate(el=>el.scrollTop)).toBe(0);
});
for (const theme of ['light', 'dark'])
  test(`properties layouts and navigation ${theme}`, async ({ page }, info) => {
    await setup(page, theme);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/properties');
    await page.addStyleTag({ content: 'nextjs-portal { display:none !important; }' });
    await expect(page).toHaveURL(/id=p0/, { timeout: 30000 });
    await expect(page.getByRole('heading', { name: 'Jane Cooper' })).toBeVisible();
    await expect(page.getByText('HVAC Unit 1', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Carrier \u00b7/)).toBeVisible();
    await expect(page.getByText(/^Rheem \u00b7/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Message Jane' })).toHaveAttribute('href', '/messages?view=client&property=p0&client=p0');
    await expect(page.getByText('1 systems', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath(`1440-systems-${theme}.png`) });
    await page.getByRole('link').filter({ hasText: 'Marcus Reed' }).filter({ visible: true }).click();
    await expect(page.getByText('No systems recorded yet')).toBeVisible();
    await page.screenshot({ path: info.outputPath(`1440-empty-${theme}.png`) });
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect(page.getByRole('region', { name: 'Property detail' })).toBeHidden();
    await page.screenshot({ path: info.outputPath(`1024-list-${theme}.png`) });
    await page.getByRole('link').filter({ hasText: 'Jane Cooper' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/properties\/p0/);
    await expect(page.getByRole('heading', { name: 'Jane Cooper' })).toBeVisible();
    await page.getByRole('link', { name: '‹ Properties', exact: true }).click();
    await expect(page).toHaveURL(/\/properties\?/);
    await expect(page.getByRole('region', { name: 'Clients' })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: info.outputPath(`390-list-${theme}.png`) });
    await page.getByRole('link').filter({ hasText: 'Jane Cooper' }).filter({ visible: true }).click();
    await expect(page.getByText('HVAC Unit 1', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Carrier \u00b7/)).toBeVisible();
    await expect(page.getByText(/^Rheem \u00b7/)).toBeVisible();
    await fullMobile(page, info.outputPath(`390-systems-${theme}.png`));
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await page.getByRole('tab', { name: 'Documents' }).click();
    await expect(page.getByRole('link', { name: 'Open', exact: true })).toHaveAttribute('href', 'https://example.com/inspection.pdf');
    await page.getByRole('button', { name: 'More actions', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: '‹ Properties', exact: true }).click();
    await expect(page).toHaveURL(/\/properties\?/);
    await expect(page.getByRole('region', { name: 'Clients' })).toBeVisible();
    await page.getByRole('link').filter({ hasText: 'Marcus Reed' }).filter({ visible: true }).click();
    await expect(page.getByText('No systems recorded yet')).toBeVisible();
    await fullMobile(page, info.outputPath(`390-empty-${theme}.png`));
    expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth <= document.querySelector('main')!.clientWidth)).toBe(true);
    await page.getByRole('link', { name: '‹ Properties', exact: true }).click();
    await expect(page).toHaveURL(/\/properties\?/);
    await expect(page.getByRole('region', { name: 'Clients' })).toBeVisible();
    await page.getByRole('button', { name: /Sort: Next message/ }).click();
    await page.getByRole('button', { name: 'Name A–Z', exact: true }).click();
    await expect(page).toHaveURL(/sort=name/);
    const search = page.getByRole('textbox', { name: 'Search client, address or city' }).filter({ visible: true });
    await search.fill('Jane');
    await expect(page).toHaveURL(/q=Jane/);
    await expect(page.getByRole('link').filter({ hasText: 'Marcus Reed' }).filter({ visible: true })).toHaveCount(0);
    await page.goBack();
    await expect(search).toHaveValue('');
  });
test('URL filters, load more, panel retry and retained actions', async ({ page }) => {
  await setup(page, 'light');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/manage-properties?filter=pending&sort=name&page=1');
  await expect(page.getByRole('heading', { name: 'Tom Alvarez' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue setup' })).toBeVisible();
  await page.getByRole('button', { name: /All clients/ }).click();
  await page.getByRole('combobox', { name: 'State', exact: true }).selectOption('CA');
  await expect(page).toHaveURL(/state=CA/);
  await expect(page.getByRole('heading', { name: 'Priya Shah' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'State', exact: true })).toHaveValue('CA');
  await page.getByRole('textbox', { name: 'Search client, address or city' }).filter({ visible: true }).fill('no matching client');
  await expect(page.getByText('No clients match.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Property detail' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('link').filter({ hasText: 'Jane Cooper' }).filter({ visible: true })).toBeVisible();
  let systemsUnavailable = true;
  await page.route('**/api/property/my-properties/p0/systems', route => route.fulfill({ status: systemsUnavailable ? 500 : 200, contentType: 'application/json', body: JSON.stringify(systemsUnavailable ? { detail: 'Temporary failure' } : systems) }));
  await page.goto('/properties/p0?id=p0');
  await expect(page.getByRole('alert').filter({ hasText: "Couldn't load systems" })).toBeVisible();
  systemsUnavailable = false;
  await page.getByRole('alert').filter({ hasText: "Couldn't load systems" }).getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('HVAC Unit 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit property', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Edit Property', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Delete Property/ })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/properties?sort=name');
  await expect(page.getByRole('button', { name: 'Load more' })).toBeVisible();
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByRole('link').filter({ hasText: 'Tom Alvarez' }).filter({ visible: true })).toBeVisible();
});

for (const theme of ['light', 'dark']) test(`water heater row review ${theme}`, async ({page}, info) => {
  await setup(page, theme);
  await page.emulateMedia({reducedMotion:'reduce'});
  const heater = {...systems[1], system_id:'water-review', name:'Unit 1', brand:'Whirlpool', current_age:12.2, lifespan_min:8, lifespan_max:8, mfg_year:null, lifecycle_status:'critical', inspector_remaining_life_qualitative:'nearing the end of its typical life expectancy', inspector_remaining_life_as_of:'2025-10-14', remaining_life_source:'inspection_report', inspector_estimate_ignored_reason:'qualitative_only', review_flags:[{code:'qualitative_remaining_life',severity:'medium',message:'Inspector wrote "nearing the end of its typical life expectancy" on Oct 14, 2025 without a number; no remaining-life date was invented. Confirm the system\'s condition.'}]};
  await page.route('**/api/property/my-properties/p0/systems', route => route.fulfill({json:[heater]}));
  for (const width of [1440,390]) {
    await page.setViewportSize({width,height:1000});
    await page.goto('/properties/p0');
    await page.addStyleTag({content:'nextjs-portal {display:none!important}'});
    for (const surface of ['tab','modal']) {
      if (surface === 'tab') await page.getByRole('tab',{name:/Systems/}).click();
      else {
        await page.getByRole('tab',{name:'Overview',exact:true}).click();
        await page.getByRole('button',{name:'View all',exact:true}).click();
      }
      const scope = surface === 'tab' ? page.getByRole('tabpanel') : page.getByRole('dialog',{name:'Home systems'});
      const row = scope.locator('.systems-row');
      await expect(row).toHaveCount(1);
      await expect(row.getByRole('heading',{name:'Water Heater Unit 1'})).toBeVisible();
      await expect(row.locator('.systems-description')).toContainText('Whirlpool \u00b7 12.2 yrs old \u00b7 typical life 8 yrs');
      await expect(row.locator('details')).toHaveCount(0);
      await expect(row.getByText('Confirm condition',{exact:true})).toHaveCount(0);
      await expect(row.locator('.system-notes, .system-notes-toggle, .system-no-notes')).toHaveCount(0);
      await expect(row).not.toContainText(/invented|without a number|Nearing the end of its typical life expectancy/);
      await row.getByRole('button',{name:'Edit Water Heater Unit 1',exact:true}).focus();
      if(surface === 'tab') {
        await page.keyboard.press('Tab');
        await expect(row.getByRole('button',{name:'More actions for Water Heater Unit 1'})).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('menuitem',{name:'Record replacement'})).toBeVisible();
        await page.keyboard.press('Escape');
      }
      await row.getByRole('heading').click();
      await row.screenshot({path:info.outputPath(`${width}-${surface}-${theme}.png`)});
      if (surface === 'modal') await page.keyboard.press('Escape');
    }
  }
});

test('unknown age button opens existing age form in tab and modal', async ({page}) => {
  await setup(page, 'light');
  await page.route('**/api/property/my-properties/p0/systems', route => route.fulfill({json:[{...systems[0],current_age:null,age_unknown:true,lifecycle_status:'unknown'}]}));
  await page.goto('/properties/p0');
  await page.getByRole('tab',{name:/Systems/}).click();
  const row = page.getByRole('tabpanel').locator('.systems-row');
  await expect(row.locator('.system-life')).toHaveCount(0);
  await row.getByRole('button',{name:'Set age for HVAC Unit 1'}).click();
  await expect(page.getByRole('heading',{name:'Set System Age'})).toBeVisible();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('tab',{name:'Overview',exact:true}).click();
  await page.getByRole('button',{name:'View all',exact:true}).click();
  const modal = page.getByRole('dialog',{name:'Home systems'});
  await expect(modal.locator('.system-life')).toHaveCount(0);
  await modal.getByRole('button',{name:'Set age for HVAC Unit 1'}).click();
  await expect(modal.getByRole('heading',{name:'Set System Age'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal.getByRole('heading',{name:'Set System Age'})).toHaveCount(0);
  await expect(modal).toBeVisible();
});
