import { test, expect, type Page, type TestInfo } from '@playwright/test'

async function setup(page: Page) {
  const state = { loginStatus: 200, signupError: '', otpError: false, emailEnabled: true, loginCalls: 0, signups: [] as Record<string, unknown>[], sends: [] as Record<string, unknown>[] }
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('auth-fixture-initialized')) { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('auth-fixture-initialized', '1') }
    document.addEventListener('DOMContentLoaded', () => { const style = document.createElement('style'); style.textContent = 'nextjs-portal { display:none !important }'; document.head.append(style) })
  })
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    const body = route.request().postDataJSON()
    const send = (value: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(value) })
    if (path === '/api/auth/login') {
      state.loginCalls++
      await new Promise(resolve => setTimeout(resolve, 200))
      return state.loginStatus === 200 ? send({ success: true, user_id: 'agent', email: 'alex@example.com', first_name: 'Alex', last_name: 'Morgan', access_token: 'agent-token', refresh_token: 'refresh-token' }) : send({ detail: 'Invalid credentials' }, state.loginStatus)
    }
    if (path === '/api/auth/otp/preregister/send') { state.sends.push(body); return send({ success: !state.otpError && (!!body.phone || state.emailEnabled), message: 'Code sent' }, state.otpError ? 500 : 200) }
    if (path === '/api/auth/signup') { state.signups.push(body); return state.signupError ? send({ detail: state.signupError }, 400) : send({ success: true, user_id: 'new-agent', message: 'Account created and verified successfully' }) }
    if (path === '/api/auth/user/me') return send({ user_id: 'agent', first_name: 'Alex', last_name: 'Morgan', role: 'Realtor', sms_consent: false })
    if (path === '/api/brokerages/me') return send({ membership: null })
    if (path === '/api/billing/status') return send({ has_subscription: false, capabilities: {} })
    return send({ items: [], properties: [], processes: [] })
  })
  return state
}
async function capture(page: Page, info: TestInfo, name: string) { await page.screenshot({ path: info.outputPath(`${name}.png`), fullPage: true }) }
async function details(page: Page) {
  await page.getByLabel('First name', { exact: true }).fill('Alex')
  await page.getByLabel('Last name', { exact: true }).fill('Morgan')
  await page.getByLabel('Email', { exact: true }).fill('alex@example.com')
  await page.getByLabel('Username', { exact: true }).fill('alex_morgan')
  await page.getByLabel('Mobile number', { exact: true }).fill('(727) 555-0123')
  await page.getByLabel('Password', { exact: true }).fill('A-long-password-123!')
}
async function codes(page: Page, email = true) {
  await page.getByLabel('SMS code digit 1').fill('123456')
  if (email) await page.getByLabel('Email code digit 1').fill('654321')
}

test('brokerage login shares the responsive account navigation and recovery route', async ({ page }, info) => {
  await setup(page)
  await page.goto('/broker/login')
  await expect(page.getByRole('heading', { name: 'Brokerage login' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Brokerage', exact: true })).toHaveAttribute('aria-current', 'page')
  for (const width of [1440, 820, 375]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await capture(page, info, `brokerage-login-${width}`)
  }
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused()
  await page.getByRole('link', { name: /Forgot/ }).click()
  await expect(page).toHaveURL(/\/forgot-password\?account=broker$/)
})

for (const [agent, broker] of [['/login', '/broker/login'], ['/sign-up', '/broker/signup'], ['/forgot-password', '/forgot-password?account=broker']]) {
  test(`${broker} matches ${agent} and shows only the form on narrow screens`, async ({ page }) => {
    await setup(page)
    const measured: unknown[] = []
    for (const path of [agent, broker]) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      for (const width of [390, 768, 1024, 1099, 1100, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        if (width < 1100) await expect(page.locator('main > aside')).toBeHidden()
        else await expect(page.locator('main > aside')).toBeVisible()
      }
      const sizes = []
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({ width, height: 900 })
        sizes.push(await page.evaluate(() => ['h1', 'main > section > div:last-child', 'label[for=email]', '#email', 'button[type=submit]', 'main > aside h2'].map(selector => {
          const element = document.querySelector(selector)!, style = getComputedStyle(element), box = element.getBoundingClientRect()
          return { selector, x: box.x, width: selector === 'h1' ? 0 : box.width, font: [style.fontFamily, style.fontSize, style.fontWeight], padding: style.padding, border: style.border, background: style.backgroundColor, color: style.color }
        })))
      }
      measured.push(sizes)
    }
    expect(measured[1]).toEqual(measured[0])
  })
}

for (const path of ['/login', '/broker/login']) test(`an early click on ${path} never puts credentials in the address`, async ({ page }) => {
  await setup(page)
  let body: unknown
  const addresses: string[] = []
  page.on('request', request => { if (request.isNavigationRequest()) addresses.push(request.url()) })
  await page.route('**/api/auth/**/login', async route => { body = route.request().postDataJSON(); await route.fulfill({ status: 401, json: { detail: 'Invalid credentials' } }) })
  await page.route('**/api/auth/login', async route => { body = route.request().postDataJSON(); await route.fulfill({ status: 401, json: { detail: 'Invalid credentials' } }) })
  // Hold the page's scripts back, as a slow connection would.
  await page.route('**/_next/**/*.js*', async route => { await new Promise(resolve => setTimeout(resolve, 1500)); await route.continue().catch(() => {}) })
  await page.goto(path, { waitUntil: 'commit' })
  await page.getByLabel('Email', { exact: true }).fill('early@example.com')
  await page.getByLabel('Password', { exact: true }).fill('EarlySecret1!')
  await expect(page.locator('form')).toHaveAttribute('method', 'post')
  await expect(page.locator('button[type=submit]')).toBeDisabled()
  await page.getByLabel('Password', { exact: true }).press('Enter')
  await page.locator('button[type=submit]').click({ timeout: 30_000 })
  await expect(page.getByText('That email or password is wrong.')).toBeVisible()
  expect(body).toEqual({ email: 'early@example.com', password: 'EarlySecret1!' })
  expect(addresses.join()).not.toMatch(/password|EarlySecret/)
})

test('login desktop/mobile, validation, password toggle, and recovery navigation', async ({ page }, info) => {
  const state = await setup(page)
  await page.goto('/login')
  await capture(page, info, 'login-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await capture(page, info, 'login-mobile')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByLabel('Email', { exact: true })).toBeFocused()
  await capture(page, info, 'login-validation-error')
  await page.getByLabel('Email', { exact: true }).fill('alex@example.com')
  await page.getByLabel('Password', { exact: true }).fill('incorrect')
  await page.getByRole('button', { name: 'Show password', exact: true }).click()
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
  await expect(page.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true')
  state.loginStatus = 401
  await page.getByLabel('Password', { exact: true }).press('Enter')
  await expect(page.getByRole('alert').filter({ hasText: 'That email or password is wrong.' })).toBeVisible()
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('alex@example.com')
  await capture(page, info, 'login-credentials-error')
  state.loginStatus = 500
  await page.getByLabel('Password', { exact: true }).fill('incorrect')
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByText('We couldn’t log you in. Please try again.')).toBeVisible()
  await capture(page, info, 'login-server-error')
  await page.getByRole('link', { name: 'Forgot?', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Forgot password?' })).toBeVisible()
  await capture(page, info, 'password-recovery')
})

for (const persistent of [false, true]) test(`login persistence ${persistent} and safe redirect`, async ({ page }) => {
  const state = await setup(page)
  await page.goto(persistent ? '/login?next=https://evil.example' : '/login?next=/profile')
  await page.getByLabel('Email', { exact: true }).fill('alex@example.com')
  await page.getByLabel('Password', { exact: true }).fill('secret-password')
  if (persistent) await page.getByLabel('Keep me logged in').check()
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await page.waitForURL(url => url.pathname === (persistent ? '/dashboard' : '/profile'))
  expect(state.loginCalls).toBe(1)
  const stored = await page.evaluate(() => ({ local: localStorage.getItem('authToken'), session: sessionStorage.getItem('authToken') }))
  expect(stored).toEqual(persistent ? { local: 'agent-token', session: null } : { local: null, session: 'agent-token' })
})

test('invited agent signup layouts, field errors, codes, cooldown, and success', async ({ page }, info) => {
  const state = await setup(page)
  await page.goto('/signup?next=/broker/invitation')
  await capture(page, info, 'signup-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await capture(page, info, 'signup-mobile')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByLabel('First name')).toBeFocused()
  await capture(page, info, 'signup-validation-error')
  await details(page)
  await page.getByLabel('Password', { exact: true }).fill('short')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused()
  await capture(page, info, 'signup-short-password-error')
  await page.getByLabel('Password', { exact: true }).fill('A-long-password-123!')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeVisible()
  expect(state.sends).toEqual([{ phone: '+17275550123' }, { email: 'alex@example.com' }])
  await expect(page.getByRole('button', { name: /Resend SMS code in/ })).toBeDisabled()
  await capture(page, info, 'signup-verify-mobile')
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(page.getByLabel('SMS code digit 1')).toBeFocused()
  await capture(page, info, 'signup-code-validation-error')
  await codes(page)
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(page).toHaveURL(/\/login\?.*created=1/)
  expect(state.signups[0].phone_otp).toBe('123456')
  expect(state.signups[0].email_otp).toBe('654321')
  await expect(page.getByText('Your account is ready. Log in to get started.')).toBeVisible()
})

for (const [kind, message, expected] of [
  ['duplicate', 'Email or username already exists. Please use different credentials.', 'That email or username is already in use.'],
  ['password', 'Password error: compromised password', 'That password wasn’t accepted.'],
  ['phone-code', 'Invalid or expired phone verification code', 'That code is wrong or has expired.'],
  ['email-code', 'Invalid or expired email verification code', 'That code is wrong or has expired.'],
  ['server', 'Registration failed', 'We couldn’t create your account.'],
]) test(`invited agent signup ${kind} error`, async ({ page }, info) => {
  const state = await setup(page); state.signupError = message
  await page.goto('/signup?next=/broker/invitation'); await details(page)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await codes(page)
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: expected })).toBeVisible()
  await capture(page, info, `signup-${kind}-error`)
})

test('invitation signup requires email verification and handles unavailable legal links', async ({ page }, info) => {
  const state = await setup(page); state.otpError = true
  await page.goto('/signup?next=/broker/invitation'); await details(page)
  await page.getByRole('button', { name: 'Terms', exact: true }).click()
  await expect(page.getByText(/Terms is not available here yet/)).toBeVisible()
  await capture(page, info, 'signup-legal-unavailable')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByText('We couldn’t send your verification codes. Please try again.')).toBeVisible()
  await capture(page, info, 'signup-send-error')
  state.otpError = false; state.emailEnabled = false
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByText('Email verification is required to join a brokerage, but is currently unavailable. Please try again later.')).toBeVisible()
  expect(state.signups).toHaveLength(0)
})
