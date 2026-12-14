import { test, expect, type Page } from '@playwright/test'
async function setup(page: Page, signedIn: boolean, theme: string) {
  page.on('pageerror', error => { throw error })
  await page.addInitScript(({signedIn,theme}) => {
    localStorage.setItem('theme', theme)
    if(signedIn) { localStorage.setItem('userId','status-test'); localStorage.setItem('authToken','fake-test-token'); localStorage.setItem('userName','Alex Morgan') }
  }, {signedIn,theme})
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    const body = path === '/api/auth/user/me' ? {id:'status-test',first_name:'Alex',last_name:'Morgan',role:'agent',sms_consent:false,capabilities:{features:{}}} : path === '/api/billing/status' ? {plan:'core',plan_name:'Core',capabilities:{},property_limit:10,total_properties:0} : path === '/api/brokerages/me' ? {membership:null} : path.includes('my-properties') || path.includes('process') || path.includes('requiring-action') ? [] : {items:[],pending_update_count:0}
    return route.fulfill({json:body})
  })
}
for (const theme of ['light','dark']) for (const kind of ['shield','signed-in','signed-out']) for (const width of kind === 'signed-out' ? [1440] : [1440,390]) {
 test(`${kind} ${width} ${theme}`, async ({page}) => {
    await setup(page,kind !== 'signed-out',theme)
    await page.setViewportSize({width,height:width === 1440 ? 1000 : 844})
    const response = await page.goto(kind === 'shield' ? '/shield' : '/unknown-status-test')
    expect(response?.status()).toBe(kind === 'shield' ? 200 : 404)
    const heading = page.locator('#status-heading')
    await expect(heading).toBeVisible()
    await expect(heading).toBeFocused()
    await expect(page).toHaveTitle(kind === 'shield' ? 'Shield · Viano' : 'Page not found · Viano')
    await expect(page.locator('.status-search')).toHaveCount(kind === 'signed-in' ? 1 : 0)
    if(kind !== 'shield') await expect(page.locator('[aria-current="page"]')).toHaveCount(0)
    if(kind === 'shield' && width === 390) await expect(page.getByRole('link',{name:'Profile',exact:true})).toHaveAttribute('aria-current','page')
    await page.addStyleTag({content: "nextjs-portal { display: none !important; }"})
    await page.screenshot({path:`.preview/status-pages/${kind}-${width}-${theme}.png`,fullPage:true})
    await page.setViewportSize({width:360,height:800})
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
 })
}
test('missing property uses framework not-found and search forwards q', async ({page}) => {
 await setup(page,true,'light')
 await page.goto('/manage-properties/missing-test-property')
 await expect(page.locator('#status-heading')).toHaveText("We couldn't find that property")
 await expect(page.getByRole('heading',{name:'Page not found',exact:true})).toBeVisible()
 await expect(page.locator('[aria-current="page"]')).toHaveCount(0)
 await page.getByRole('searchbox').fill('Alex & Main')
 await page.getByRole('searchbox').press('Enter')
 await expect(page).toHaveURL(/manage-properties\?q=Alex\+%26\+Main/)
})

test('nested unknown URL clears section selection', async ({page}) => {
 await setup(page,true,'light')
 const response = await page.goto('/messages/unknown-status-test')
 expect(response?.status()).toBe(404)
 await expect(page.locator('#status-heading')).toHaveText("We couldn't find that page")
 await expect(page.locator('[aria-current="page"]')).toHaveCount(0)
 await expect(page.getByRole('link',{name:'Go to Dashboard',exact:true})).toHaveAttribute('href','/dashboard')
 await page.getByRole('button',{name:'Shield BETA',exact:true}).click()
 await expect(page).toHaveURL(/shield/)
 await expect(page.getByRole('button',{name:'Shield BETA',exact:true})).toHaveAttribute('aria-current','page')
})
