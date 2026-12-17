import {test,expect,type Page} from '@playwright/test';
const plans=[{slug:'core',name:'Core Plan',monthly_price:49,property_limit:15},{slug:'pro',name:'Pro Plan',monthly_price:99,property_limit:50},{slug:'elite',name:'Elite Plan',monthly_price:149,property_limit:100}];
async function setup(page:Page,theme='light',mode='active') {
  const state={plan:mode==='free'?'free':mode==='brokerage'?'brokerage':mode==='overlimit'?'elite':'core',failPlans:false,failChange:false,changes:[] as unknown[],checkouts:[] as unknown[],previews:[] as unknown[]};
  await page.addInitScript(theme=>{localStorage.setItem('userId','billing-test');localStorage.setItem('authToken','fixture-token');localStorage.setItem('userName','David Citro');localStorage.setItem('theme',theme)},theme);
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    const send=(json:unknown,status=200)=>route.fulfill({status,json});
    const plan=plans.find(p=>p.slug===state.plan);
    if(path==='/api/auth/user/me') return send({id:'billing-test',first_name:'David',last_name:'Citro',sms_consent:true,capabilities:{features:{property_valuation:{allowed:true}}}});
    if(path==='/api/billing/status') return send({user_id:'billing-test',funding_source:mode==='brokerage'?'brokerage':'individual',brokerage_name:mode==='brokerage'?'Coastal Realty':null,plan:state.plan,plan_name:plan?.name||'Free',monthly_cost:plan?.monthly_price||0,has_subscription:mode!=='free',status:mode==='past-due'?'past_due':mode==='free'?'free':'active',active_properties:mode==='brokerage'?17:mode==='overlimit'?60:mode==='free'?1:12,total_properties:99,property_limit:mode==='brokerage'?30:plan?.property_limit||2,free_property_limit:2,paused_reason:mode==='past-due'?'payment_failed':null,paused_count:mode==='past-due'?7:0,suspended_message_count:mode==='past-due'?7:0,subscription:mode==='free'?null:{plan:plan?.slug||'core',plan_name:plan?.name||'Core Plan',monthly_cost:plan?.monthly_price||49,status:mode==='past-due'?'past_due':'active',cancel_at_period_end:false,current_period_end:'2027-01-01'}});
    if(path==='/api/billing/plans') return state.failPlans?send({detail:'Catalog unavailable'},500):send({plans});
    if(path==='/api/billing/preview-plan-change') {state.previews.push(route.request().postDataJSON());return send({plan:'pro',plan_name:'Pro Plan',current_plan:state.plan,current_plan_name:'Core Plan',currency:'usd',amount_due:2300,subtotal:2300,total:2300,proration_date:12345,lines:[{description:'Remaining time on Pro Plan',amount:2300,currency:'usd',proration:true}],next_renewal_amount:9900,next_billing_date:'2027-01-01'})}
    if(path==='/api/billing/change-plan') {state.changes.push(route.request().postDataJSON());if(state.failChange)return send({detail:'Payment failed'},500);state.plan='pro';return send({changed:true,plan:'pro',plan_name:'Pro Plan',monthly_cost:99,property_limit:50})}
    if(path==='/api/billing/create-checkout-session') {state.checkouts.push(route.request().postDataJSON());return send({checkout_url:'http://127.0.0.1:3000/billing?checkout=fixture'})}
    if(path==='/api/billing/portal') return send({portal_url:'http://127.0.0.1:3000/billing?portal=fixture'});
    if(path==='/api/property/bulk-upload/quota') return send({current_count:12,max_allowed:plan?.property_limit||2,remaining:3});
    if(path==='/api/outreach') return send({month:'2026-12',pending_update_count:0,items:[],overdue_items:[]});
    if(path==='/api/brokerages/me')return send({membership:null});
    return send([]);
  });
  return state;
}
for(const theme of ['light','dark'])for(const mode of ['active','past-due','brokerage'])test(`${theme} ${mode} screenshots`,async({page},info)=>{
  await setup(page,theme,mode);
  await page.setViewportSize({width:1440,height:1050});
  await page.goto('/billing');
  await expect(page.getByRole('heading',{name:mode==='brokerage'?'Brokerage plan · $0':'Core Plan · $49/month',exact:true})).toBeVisible();
  if(mode==='brokerage') {await expect(page.locator('.billing-plan')).toHaveCount(0);await expect(page.getByText('Funded by Coastal Realty')).toBeVisible();await expect(page.getByText('Review your personal plan',{exact:true})).toBeVisible()}
  else {await expect(page.locator('.billing-plan')).toHaveCount(3);await expect(page.getByRole('table')).toBeVisible();await expect(page.getByText('Priority support',{exact:true})).toHaveCount(0)}
  if(mode==='past-due')await expect(page.locator('.billing-banner')).toContainText('7 scheduled messages are paused');
  await page.addStyleTag({content:'nextjs-portal{display:none!important}'});
  await page.screenshot({path:info.outputPath(`desktop-1440-${mode}-${theme}.png`)});
  if(mode==='active') {
    await page.setViewportSize({width:390,height:844});
    await expect(page.getByRole('heading',{name:'Plans & billing',exact:true}).filter({visible:true})).toBeVisible();
    await expect(page.getByRole('table')).toBeHidden();
    const popular=await page.locator('.billing-popular').boundingBox(), current=await page.locator('.billing-your-plan').boundingBox();
    expect(popular!.y).toBeLessThan(current!.y);
    await page.screenshot({path:info.outputPath(`mobile-390-top-${theme}.png`)});
    await page.locator('.billing-custom').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`mobile-390-bottom-${theme}.png`)});
    for(const width of [360,768]){await page.setViewportSize({width,height:900});expect(await page.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)}
  }
});
test('plan preview, focus trap, cancel, failure and confirmed proration refresh',async({page})=>{
  const state=await setup(page);
  await page.goto('/billing');
  await page.getByRole('button',{name:'Switch to Pro Plan',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog).toContainText('Due today: $23');
  expect(state.changes).toHaveLength(0);
  for(let i=0;i<8;i++){await page.keyboard.press('Tab');expect(await dialog.evaluate(el=>el.contains(document.activeElement))).toBe(true)}
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button',{name:'Switch to Pro Plan',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Switch to Pro Plan',exact:true}).click();
  state.failChange=true;
  await dialog.getByRole('button',{name:'Confirm switch',exact:true}).click();
  await expect(dialog.getByRole('alert')).toContainText("We couldn't change your plan");
  state.failChange=false;
  await dialog.getByRole('button',{name:'Confirm switch',exact:true}).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.billing-toast')).toContainText("You're on Pro Plan.");
  await expect(page.locator('#current-plan-title')).toContainText('Pro Plan');
  expect(state.changes.at(-1)).toEqual({plan:'pro',proration_date:12345});
  await page.getByRole('button',{name:'Manage billing',exact:true}).click();
  await expect(page).toHaveURL(/portal=fixture/);
});
test('free tier uses checkout; plan catalog error retains current card',async({page})=>{
  const state=await setup(page,'light','free');state.failPlans=true;
  await page.goto('/billing');
  await expect(page.getByRole('heading',{name:'Free · 2 properties'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Retry plans'})).toBeVisible();
  state.failPlans=false;
  await page.getByRole('button',{name:'Retry plans'}).click();
  await page.getByRole('button',{name:'Switch to Pro Plan',exact:true}).click();
  await expect(page).toHaveURL(/checkout=fixture/);
  expect(state.checkouts).toEqual([{plan:'pro'}]);expect(state.previews).toHaveLength(0);
});
test('over-limit downgrade explains disabled state',async({page})=>{
  await setup(page,'light','overlimit');await page.goto('/billing');
  await expect(page.getByRole('button',{name:'Switch to Core Plan',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Switch to Pro Plan',exact:true})).toBeDisabled();
  await expect(page.getByText('You have 60 properties. Pro Plan allows 50.')).toBeVisible();
});
