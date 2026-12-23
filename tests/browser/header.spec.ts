import { test, expect, type Page } from '@playwright/test'

// The desktop header keeps one 102px row at every width from lg (1024px) up, whatever the title.
const ROUTES = [
  { path: '/requiring-action', title: 'Properties Requiring Attention' },
  { path: '/top-appreciating-properties', title: 'Top Appreciating Properties' },
  { path: '/recent-alerts', title: 'Property Alerts' },
  { path: '/dashboard', title: 'Welcome Back, David!' },
]
const WIDTHS = [1024, 1100, 1180, 1280, 1440]

async function signIn(page: Page, theme: 'light' | 'dark', origin: string) {
  await page.addInitScript(t => {
    localStorage.setItem('userId', 'test-agent'); localStorage.setItem('authToken', 'test-token')
    localStorage.setItem('userName', 'David Citro'); localStorage.setItem('theme', t)
  }, theme)
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort()
    const send = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (url.pathname === '/api/auth/user/me') return send({ id: 'test-agent', first_name: 'David', last_name: 'Citro', sms_consent: true })
    if (url.pathname === '/api/brokerages/me') return send({ membership: null })
    if (url.pathname === '/api/billing/status') return send({ has_subscription: true, capabilities: {} })
    return send({ detail: 'Not needed for the header' }, 404)
  })
}

for (const theme of ['light', 'dark'] as const) {
  for (const { path, title } of ROUTES) {
    test(`${path} header stays on one 102px row (${theme})`, async ({ page, baseURL }, testInfo) => {
      await signIn(page, theme, new URL(baseURL!).origin)
      await page.setViewportSize({ width: WIDTHS[0], height: 900 })
      await page.goto(path)
      await expect(page.locator('[data-loading-frame]')).toHaveCount(0)
      const header = page.locator('header').filter({ has: page.getByRole('heading', { level: 1 }) })
      const h1 = header.getByRole('heading', { level: 1, name: title })
      const add = header.getByRole('link', { name: 'Add New Property', exact: true })
      const profile = header.getByRole('link', { name: 'David Citro – View profile', exact: true })
      await expect(h1).toBeVisible()
      await expect(h1).toHaveAttribute('title', title)
      await expect(h1).toHaveCSS('white-space', 'nowrap')
      await expect(h1).toHaveCSS('text-overflow', 'ellipsis')
      const orange = await add.evaluate(el => getComputedStyle(el).backgroundColor)

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 })
        const box = (await header.boundingBox())!
        expect(box.height, `${path} @ ${width}px`).toBe(102)
        // Title block and controls sit side by side inside the header, nothing spills sideways.
        const title_ = (await h1.locator('..').boundingBox())!
        const controls = (await add.locator('..').boundingBox())!
        expect(controls.x).toBeGreaterThanOrEqual(title_.x + title_.width)
        expect(controls.y).toBeGreaterThan(box.y)
        expect(controls.y + controls.height).toBeLessThan(box.y + box.height)
        expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)

        await expect(h1).toHaveCSS('font-size', width < 1280 ? '24px' : '30px')
        await expect(profile.getByText('View Profile')).toBeVisible({ visible: width >= 1280 })
        await expect(profile.getByText('David Citro')).toBeVisible({ visible: width >= 1280 })
        await expect(add.getByText('Add New Property')).toBeVisible({ visible: width >= 1152 })
        if (width < 1152) {
          const addBox = (await add.boundingBox())!
          expect([addBox.width, addBox.height]).toEqual([44, 44])
        }
        expect(await add.evaluate(el => getComputedStyle(el).backgroundColor)).toBe(orange)
        await header.screenshot({ path: testInfo.outputPath(`${theme}-${width}.png`) })
      }
    })
  }
}
