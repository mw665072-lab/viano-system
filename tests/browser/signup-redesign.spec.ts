import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page) {
  page.on('pageerror', error => { throw error })
  const state = { error: '', field: '', loginFails: false, sends: [] as Record<string, unknown>[], signups: [] as Record<string, unknown>[] }
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('signup-test')) { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('signup-test', '1') }
    document.addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = 'nextjs-portal { display: none !important; }'; document.head.append(style) })
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path === '/api/auth/otp/preregister/send') { state.sends.push(route.request().postDataJSON()); return send({ success: true }) }
    if (path === '/api/auth/signup') {
      state.signups.push(route.request().postDataJSON())
      return state.error ? send({ detail: { code: state.error, field: state.field } }, state.error === 'rate_limited' ? 429 : 400) : send({ success: true, user_id: 'agent' })
    }
    if (path === '/api/auth/login') return state.loginFails ? send({ detail: 'Unavailable' }, 500) : send({ success: true, user_id: 'agent', email: 'alex@example.com', first_name: 'Alex', last_name: 'Morgan', access_token: 'test-access', refresh_token: 'test-refresh' })
    if (path === '/api/auth/user/me') return send({ user_id: 'agent', email: 'alex@example.com', first_name: 'Alex', last_name: 'Morgan', sms_consent: false })
    if (path === '/api/billing/status') return send({ has_subscription: false, capabilities: {}, free_property_limit: 2 })
    return send({ items: [], properties: [], processes: [], membership: null })
  })
  return state
}

async function fillDetails(page: Page) {
  await page.getByLabel('First name', { exact: true }).fill('Alex')
  await page.getByLabel('Last name', { exact: true }).fill('Morgan')
  await page.getByLabel('Work email', { exact: true }).fill('alex@example.com')
  await page.getByLabel('Mobile number', { exact: true }).fill('7275550123')
  await page.getByLabel('Password', { exact: true }).fill('UniquePassword123!')
  await page.locator('#agreed').check()
}

for (const width of [1440, 390]) test(`signup screenshots and wrong-code recovery at ${width}`, async ({ page }, info) => {
  const state = await setup(page)
  await page.setViewportSize({ width, height: 1000 })
  await page.goto('/sign-up')
  await page.screenshot({ path: info.outputPath(`step-1-${width}-empty.png`), fullPage: true })
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  await expect(page.getByLabel('Username', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByLabel('First name', { exact: true })).toBeFocused()
  await page.screenshot({ path: info.outputPath(`step-1-${width}-validation.png`), fullPage: true })
  await fillDetails(page)
  await page.getByRole('button', { name: 'Show password' }).click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page).toHaveURL(/\/sign-up\/verify$/)
  expect(state.sends).toEqual([{ phone: '+17275550123' }])
  await expect(page.getByRole('button', { name: 'Verify and create account' })).toBeDisabled()
  await page.getByLabel('Text message code digit 1').fill('123')
  await page.screenshot({ path: info.outputPath(`step-2-${width}-partial.png`), fullPage: true })
  state.error = 'form_code_incorrect'
  await page.getByLabel('Text message code digit 4').fill('456')
  await expect(page.locator('#signup-error')).toHaveText("That code didn't match. Check the latest text and try again.")
  await expect(page.getByLabel('Text message code digit 1')).toBeFocused()
  await expect(page.getByLabel('Text message code digit 1')).toHaveValue('')
  await page.screenshot({ path: info.outputPath(`step-2-${width}-wrong-code.png`), fullPage: true })
  expect(state.signups).toHaveLength(1)
  expect(state.signups[0]).not.toHaveProperty('username')
  expect(state.signups[0]).not.toHaveProperty('email_otp')
  await page.getByRole('link', { name: 'Change number' }).click()
  await expect(page.getByLabel('Work email', { exact: true })).toHaveValue('alex@example.com')
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('UniquePassword123!')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  state.error = ''
  await page.getByLabel('Text message code digit 1').fill('654321')
  await expect(page).toHaveURL(/\/manage-properties\/add-properties\?welcome=1(?:&.*)?$/)
  expect(state.signups).toHaveLength(2)
  const storage = await page.evaluate(() => ({ local: localStorage.getItem('authToken'), session: sessionStorage.getItem('authToken') }))
  expect(storage).toEqual({ local: null, session: 'test-access' })
})

test('country picker search, keyboard selection and dismissal', async ({ page }) => {
  await setup(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/sign-up')
  const trigger = page.getByRole('button', { name: /^Country code:/ })
  await trigger.click()
  const search = page.getByRole('combobox', { name: 'Search countries' })
  await expect(search).toBeFocused()
  await search.fill('zzzzzz')
  await expect(page.getByRole('status')).toHaveText('No countries found. Try another name or code.')
  await search.fill('+92')
  await expect(page.getByRole('option', { name: /Pakistan/ })).toBeVisible()
  await search.press('ArrowDown')
  await search.press('Enter')
  await expect(trigger).toHaveAccessibleName('Country code: Pakistan +92')
  await expect(trigger).toBeFocused()
  await trigger.click()
  await search.press('Escape')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await trigger.click()
  await page.getByLabel('Mobile number', { exact: true }).click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('route guards, phone countries, password rules and consent', async ({ page }) => {
  const state = await setup(page)
  await page.goto('/sign-up/verify')
  await expect(page).toHaveURL(/\/sign-up$/)
  await fillDetails(page)
  await page.getByRole('button', { name: /^Country code:/ }).click()
  await page.getByRole('combobox', { name: 'Search countries' }).fill('United Kingdom')
  await page.getByRole('option', { name: /United Kingdom/ }).click()
  await page.getByLabel('Mobile number', { exact: true }).fill('7400123456')
  await page.getByLabel('Password', { exact: true }).fill('lowercaseonly')
  await page.locator('#agreed').uncheck()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page.getByText('Meet all the password requirements below.')).toBeVisible()
  await expect(page.getByText('Agree to the Terms and Privacy Policy to continue.')).toBeVisible()
  expect(state.sends).toHaveLength(0)
  await page.getByLabel('Password', { exact: true }).fill('UniquePassword123!')
  await page.locator('#agreed').check()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await expect(page).toHaveURL(/\/sign-up\/verify$/)
  expect(state.sends).toEqual([{ phone: '+447400123456' }])
  await page.reload()
  await expect(page).toHaveURL(/\/sign-up$/)
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await page.goto('/signup')
  await expect(page).toHaveURL(/\/sign-up$/)
})

for (const [code, field, message] of [
  ['form_identifier_exists', 'email', 'An account with this email already exists. Log in instead.'],
  ['form_identifier_exists', 'mobile_number', 'This number is already linked to an account.'],
  ['form_password_pwned', 'password', 'This password has shown up in a data breach. Choose a different one.'],
  ['verification_expired', '', 'That code expired. Tap Resend code to get a new one.'],
  ['rate_limited', '', 'Too many tries. Wait a minute, then resend the code.'],
]) test(`safe signup error ${code} ${field}`, async ({ page }) => {
  const state = await setup(page); state.error = code; state.field = field
  await page.goto('/sign-up'); await fillDetails(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Text message code digit 1').fill('123456')
  await expect(page.getByText(message, { exact: true })).toBeVisible()
  if (field) await expect(page.locator(`#${field}`)).toBeFocused()
  if (code === 'verification_expired') {
    await page.getByRole('button', { name: 'Resend code', exact: true }).click()
    await expect(page.getByRole('button', { name: /Resend code in/ })).toBeDisabled()
    expect(state.sends).toHaveLength(2)
  }
})

test('signup hides the brand panel instead of stacking it on narrow screens', async ({ page }) => {
  await setup(page)
  await page.goto('/sign-up')
  for (const width of [390, 768, 820, 1024, 1099, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    if (width < 1100) await expect(page.locator('main > aside')).toBeHidden()
    else await expect(page.locator('main > aside')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Viano home' }).filter({ visible: true })).toHaveCount(1)
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('keyboard, paste, countdown, responsive and dark layouts', async ({ page }, info) => {
  await setup(page)
  await page.goto('/sign-up')
  for (const width of [360, 820]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: info.outputPath(`step-1-${width}.png`), fullPage: true })
  }
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await page.screenshot({ path: info.outputPath('step-1-dark.png'), fullPage: true })
  await fillDetails(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Text message code digit 1').fill('1')
  await expect(page.getByLabel('Text message code digit 2')).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect(page.getByLabel('Text message code digit 1')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByLabel('Text message code digit 2')).toBeFocused()
  await page.clock.install()
  await page.clock.fastForward(46000)
  await page.getByRole('button', { name: 'Resend code', exact: true }).click()
  await page.getByLabel('Text message code digit 1').evaluate(element => {
    const clipboard = new DataTransfer(); clipboard.setData('text', '654321')
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true }))
  })
  await expect(page).toHaveURL(/\/manage-properties\/add-properties\?welcome=1(?:&.*)?$/)
})

test('account creation survives a failed automatic login', async ({ page }) => {
  const state = await setup(page); state.loginFails = true
  await page.goto('/sign-up'); await fillDetails(page)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel('Text message code digit 1').fill('123456')
  await expect(page).toHaveURL(/\/login\?.*created=1/)
  expect(state.signups).toHaveLength(1)
})
