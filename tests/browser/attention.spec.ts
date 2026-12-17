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
      return send(properties.map((p,i) => ({...p, flagged_systems: systems.map((s,j) => ({...s, system_id:`s-${i}-${j}`, alert_tier:'Tier 2', lifecycle_status:'critical', current_age:20-i, action_label:'Nearing end', timeframe:'Overdue'}))})));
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

for (const theme of ['light','dark']) {
  test(`attention screenshots and navigation ${theme}`, async ({page}, info) => {
    await setup(page, theme);
    await page.setViewportSize({width:1440,height:1000});
    await page.goto('/requiring-action');
    await expect(page.locator('.attention-card section')).toHaveCount(0);
    await expect(page.locator('section.attention-card')).toHaveCount(5);
    await expect(page.getByText('Message scheduled Dec 14')).toBeVisible();
    await expect(page.getByRole('link',{name:'Open scheduled message',exact:true})).toHaveAttribute('href',/id=m1/);
    await page.addStyleTag({content:'nextjs-portal{display:none!important}'});
    await page.screenshot({path:info.outputPath(`desktop-1440-${theme}.png`)});
    await page.setViewportSize({width:390,height:844});
    await expect(page.getByRole('heading',{name:'Needs attention',exact:true})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath(`mobile-390-top-${theme}.png`)});
    await page.getByRole('button',{name:'Show 5 more properties'}).click();
    await expect(page.locator('section.attention-card')).toHaveCount(10);
    await expect(page).toHaveURL(/shown=10/);
    await page.locator('section.attention-card').last().scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`mobile-390-more-${theme}.png`)});
    await page.reload();
    await expect(page.locator('section.attention-card')).toHaveCount(10);
    await page.getByRole('button',{name:'Water heater',exact:true}).click();
    await expect(page).toHaveURL(/type=water_heater/);
    await expect(page.locator('.attention-row')).toHaveCount(5);
    await page.getByLabel('Sort properties').selectOption('client');
    await expect(page).toHaveURL(/sort=client/);
  });
}
test('dismiss waits five seconds, undo cancels, failed commits restore rows', async ({page}) => {
  await setup(page, 'light');
  let calls=0;
  await page.route('**/api/property/systems/*/dismiss', route => {calls++;return route.fulfill({status:500,json:{detail:'Try again'}})});
  await page.goto('/requiring-action?shown=10');
  await expect(page.locator('section.attention-card')).toHaveCount(10);
  await page.clock.install();
  const card=page.getByRole('region',{name:'12 Harbor Way',exact:true});
  await card.getByRole('button',{name:'Dismiss HVAC Unit 1 alert'}).click();
  await expect(card.locator('.attention-row')).toHaveCount(1);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await page.clock.fastForward(6000);
  expect(calls).toBe(0);
  await expect(card.locator('.attention-row')).toHaveCount(2);
  await card.getByRole('button',{name:'Dismiss HVAC Unit 1 alert'}).click();
  await page.clock.fastForward(5001);
  await expect.poll(() => calls).toBe(1);
  await expect(page.locator('.attention-error')).toContainText("Couldn't dismiss alert");
  await expect(card.locator('.attention-row')).toHaveCount(2);
});
test('last dismissal removes card; successful commits and empty/error recovery', async ({page}) => {
  await setup(page,'light');
  let failed=true, calls=0;
  await page.route('**/api/property/requiring-action', route => route.fulfill({status:failed ? 500 : 200,json:failed ? {detail:'Unavailable'} : [{...properties[0],flagged_systems:[{...systems[0],system_id:'only',alert_tier:'Tier 2'}]}]}));
  await page.route('**/api/property/systems/only/dismiss', route => {calls++;return route.fulfill({json:{success:true,system_id:'only'}})});
  await page.goto('/requiring-action');
  await expect(page.getByRole('button',{name:'Retry',exact:true})).toBeVisible();
  failed=false;
  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(page.locator('section.attention-card')).toHaveCount(1);
  await page.clock.install();
  await page.getByRole('button',{name:'Dismiss HVAC Unit 1 alert'}).click();
  await expect(page.locator('section.attention-card')).toHaveCount(0);
  await expect(page.getByText('Nothing needs attention right now.')).toBeVisible();
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await expect(page.locator('section.attention-card')).toHaveCount(1);
  await page.getByRole('button',{name:'Dismiss HVAC Unit 1 alert'}).click();
  await page.clock.fastForward(5001);
  await expect.poll(() => calls).toBe(1);
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toHaveCount(0);
});
