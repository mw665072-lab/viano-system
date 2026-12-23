import {test, expect, type Page} from '@playwright/test';
const properties = Array.from({length:13},(_,i) => ({property_id:`p${i}`,property_name:`${12+i} Harbor Way`,address:`${12+i} Harbor Way`,location:'Tampa, FL',client_name:['Jane Cooper','Marcus Reed','Priya Shah','Tom Alvarez'][i%4],current_price:600000,last_sale_price:350000,last_sale_date:`202${i%5}-03-01`,appreciation_amount:i===0 ? 1200000 : i===12 ? 0 : i===11 ? -4100 : 90000-i*3100,appreciation_percentage:i===2 ? null : i===11 ? -1.2 : 25.4,formatted_gain:'unused'}));
async function setup(page:Page,theme:string, mode='data') {
  await page.addInitScript(({theme,mode}) => {localStorage.setItem('userId','test-agent');localStorage.setItem('authToken','test-token');localStorage.setItem('userName','David Citro');localStorage.setItem('theme',theme);localStorage.setItem('viano:capabilities',JSON.stringify({userId:'test-agent',at:Date.now(),capabilities:{property_valuation:{allowed:mode!=='locked',reason:null,next_boundary:null}},fundingSource:'individual',brokerageName:''}));}, {theme,mode});
  await page.route('**/api/**',route => {
    const path=new URL(route.request().url()).pathname;
    const send=(json:unknown,status=200)=>route.fulfill({status,json});
    if(path==='/api/auth/user/me') return send({id:'test-agent',first_name:'David',last_name:'Citro',capabilities:{features:{property_valuation:{allowed:mode!=='locked'}}}});
    if(path==='/api/billing/status') return send({funding_source:'individual',plan:'core',plan_name:'Core',has_subscription:mode!=='locked',capabilities:{property_valuation:{allowed:mode!=='locked'}}});
    if(path==='/api/property/opportunities') return send({total_opportunities:13,properties:mode==='empty' ? [] : properties});
    if(path==='/api/outreach') return send({month:'2026-12',pending_update_count:0,items:[],overdue_items:[]});
    if(path==='/api/brokerages/me') return send({membership:null});
    if(path==='/api/property/bulk-upload/quota') return send({current_count:13,max_allowed:25,remaining:12});
    if(path==='/api/billing/plans') return send({plans:[{slug:'core',name:'Core',monthly_price:29,property_limit:25}]});
    return send([]);
  });
}
for(const theme of ['light','dark']) {
  for(const mode of ['data','empty','locked']) test(`${theme} ${mode} screenshots`,async({page},info)=>{
    await setup(page,theme,mode);
    await page.setViewportSize({width:1440,height:1000});
    await page.goto('/top-appreciating-properties');
    if(mode==='data') {
      await expect(page.locator('tbody tr')).toHaveCount(10);
      await expect(page.locator('tbody tr').first()).toContainText('+$1.2M');
      await expect(page.getByRole('button',{name:'Share update'})).toHaveCount(0);
      await expect(page.locator('.appreciation-tile').first()).toContainText('11');
    } else {
      await expect(page.getByText(mode==='empty' ? 'No value gains to share yet.' : 'Top appreciating is available on a paid plan.')).toBeVisible();
      await expect(page.locator('.appreciation-summary')).toHaveCount(0);
    }
    await page.addStyleTag({content:'nextjs-portal{display:none!important}'});
    await page.screenshot({path:info.outputPath(`desktop-1440-${mode}-${theme}.png`)});
    if(mode==='data') {
      await page.setViewportSize({width:390,height:844});
      await expect(page.getByRole('heading',{name:'Top appreciating',exact:true})).toBeVisible();
      await page.screenshot({path:info.outputPath(`mobile-390-data-${theme}.png`)});
      for(const width of [360,768]) {
        await page.setViewportSize({width,height:900});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        expect(await page.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      }
      await page.getByRole('button',{name:'Show 2 more'}).click();
      await expect(page.locator('tbody tr')).toHaveCount(12);
      await expect(page.locator('tbody')).toContainText('\u2212$4.1K');
      await expect(page.locator('tbody')).not.toContainText('+$0');
      await page.getByRole('button',{name:'Est. gain'}).click();
      await expect(page.locator('th[aria-sort="ascending"]')).toContainText('Est. gain');
      await expect(page.locator('tbody tr').first()).toContainText('\u2212$4.1K');
      await page.getByRole('button',{name:'Bought',exact:true}).click();
      await expect(page.locator('th[aria-sort="descending"]')).toContainText('Bought');
    }
  });
}
test('cached access survives delayed refresh; errors retry inside card',async({page})=>{
  await setup(page,'light');
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve});
  await page.route('**/api/auth/user/me',async route=>{await gate;await route.fulfill({json:{id:'test-agent',capabilities:{features:{property_valuation:{allowed:true}}}}})});
  await page.goto('/top-appreciating-properties');
  await expect(page.locator('tbody tr')).toHaveCount(10);
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  await expect(page.getByText('Checking feature access',{exact:false})).toHaveCount(0);
  release();
  let fail=true;
  await page.route('**/api/property/opportunities',route=>route.fulfill({status:fail?500:200,json:fail?{detail:'Unavailable'}:{properties}}));
  await page.reload();
  await expect(page.locator('.appreciation-card').getByRole('button',{name:'Retry'})).toBeVisible();
  fail=false;
  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await expect(page.locator('tbody tr')).toHaveCount(10);
});
test('unknown access shows skeletons; server denial locks cached allowed access',async({page})=>{
  await setup(page,'light');
  await page.addInitScript(()=>localStorage.removeItem('viano:capabilities'));
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve});
  await page.route('**/api/auth/user/me',async route=>{await gate;await route.fulfill({json:{id:'test-agent',capabilities:{features:{property_valuation:{allowed:true}}}}})});
  await page.goto('/top-appreciating-properties');
  await expect(page.getByRole('status',{name:'Loading top appreciating properties'})).toBeVisible();
  await expect(page.getByRole('status',{name:'Loading top appreciating properties'}).locator('[data-slot=skeleton]').first()).toBeVisible();
  release();
  await expect(page.locator('tbody tr')).toHaveCount(10);
  await page.route('**/api/property/opportunities',route=>route.fulfill({status:403,json:{detail:{feature:'property_valuation',requires_upgrade:true}}}));
  await page.reload();
  await expect(page.getByRole('button',{name:'Upgrade plan',exact:true})).toBeVisible();
  await expect(page.locator('.appreciation-summary')).toHaveCount(0);
});
