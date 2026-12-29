import { test, expect, type Page } from '@playwright/test'

const all = ['Jane Cooper', 'Marcus Reed', 'Priya Shah'].map((client_name, i) => ({
    property_id: `p${i}`, property_name: `${i + 12} Harbor Way`, address: `${i + 12} Harbor Way`, location: 'Tampa, FL',
    client_name, city: 'Tampa', state: 'FL', zip_code: '33602', created_at: '2026-12-01T12:00:00Z', user_id: 'test-agent', is_draft: i === 1,
}))
const draft = all[1], confirmed = all[2]

/** A small stateful backend: a deleted property disappears from the list and its own endpoints return 404. */
async function setup(page: Page, { deleteStatus = 200, only }: { deleteStatus?: number; only?: string } = {}) {
    let properties = only ? all.filter(p => p.property_id === only) : all
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => {
        localStorage.setItem('userId', 'test-agent'); localStorage.setItem('authToken', 'test-token'); localStorage.setItem('userName', 'David Citro')
    })
    await page.route('**/api/**', route => {
        const path = new URL(route.request().url()).pathname
        const send = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
        if (path === '/api/auth/user/me') return send({ id: 'test-agent', first_name: 'David', last_name: 'Citro', sms_consent: true, capabilities: { paid: true, features: {} } })
        if (path === '/api/billing/status') return send({ funding_source: 'individual', has_subscription: true, plan: 'core', plan_name: 'Core', property_limit: 25, total_properties: 3, capabilities: {} })
        if (path === '/api/brokerages/me') return send({ membership: null })
        if (path === '/api/property/my-properties') return send(properties)
        if (path === '/api/process/my-processes') return send(properties.filter(p => !p.is_draft).map(p => ({ property_id: p.property_id, process_id: `proc-${p.property_id}`, status: 'completed', progress: 100, process_start: '2026-12-01T12:00:00Z' })))
        if (path === '/api/property/requiring-action') return send([])
        if (path === '/api/property/upcoming-touchpoints') return send({ count: 0, touchpoints: [] })
        if (path === '/api/outreach') return send({ month: '2026-12', pending_update_count: 0, properties: [], items: [], overdue_items: [] })
        if (path === '/api/outreach/contacted') return send({ count: 0, items: [] })
        if (path.startsWith('/api/process/messages/')) return send([])
        const id = path.match(/\/(p\d)(?:\/|$)/)?.[1]
        const property = properties.find(p => p.property_id === id)
        if (id && !property) return send({ detail: 'Property not found or access denied' }, 404)
        if (property && path === `/api/property/my-properties/${id}`) {
            if (route.request().method() !== 'DELETE') return send(property)
            if (deleteStatus !== 200) return send({ detail: 'Could not delete' }, deleteStatus)
            properties = properties.filter(p => p.property_id !== id)
            return send({ message: 'deleted' })
        }
        if (path.startsWith('/api/outreach/properties/')) return send({ month: '2026-12', property_id: id, items: [] })
        if (path.endsWith('/verification-status')) return send({ property_id: id, reason: 'too_new', latest_request: null, eligible: false, open_review_count: 0 })
        if (path.endsWith('/systems') || path.startsWith('/api/documents/property/')) return send([])
        return send({ detail: 'Fixture endpoint not available' }, 404)
    })
    return errors
}

/** Records the 404 heading even if it is only on screen for a moment. */
async function watchFor404(page: Page) {
    await page.evaluate(() => {
        const w = window as unknown as { saw404: boolean }
        w.saw404 = false
        new MutationObserver(() => { if (document.querySelector('#status-heading')) w.saw404 = true }).observe(document.body, { childList: true, subtree: true })
    })
    return () => page.evaluate(() => (window as unknown as { saw404: boolean }).saw404)
}

async function deleteOpenProperty(page: Page, name: string) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'More actions' }).click()
    await page.getByRole('dialog', { name: 'Property actions' }).getByRole('button', { name: 'Delete', exact: true }).click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
}

const rows = (page: Page) => page.locator('.property-row').filter({ visible: true })

for (const [kind, target] of [['pending-setup draft', draft], ['confirmed property', confirmed]] as const) {
    for (const base of ['/manage-properties', '/properties']) {
        test(`deleting a ${kind} selected in ${base} returns to the list`, async ({ page }) => {
            const errors = await setup(page)
            await page.goto(`${base}?filter=all&id=${target.property_id}`)
            const saw404 = await watchFor404(page)
            await deleteOpenProperty(page, target.client_name)
            await expect(page.getByText('Property deleted successfully!')).toBeVisible()
            await expect(rows(page)).toHaveCount(2)
            await expect(rows(page).filter({ hasText: target.client_name })).toHaveCount(0)
            await expect(page).not.toHaveURL(new RegExp(target.property_id))
            await expect(page).toHaveURL(new RegExp(`${base}\\?.*filter=all`))
            await expect(page.getByRole('heading', { name: 'Jane Cooper', exact: true })).toBeVisible()
            expect(await saw404()).toBe(false)
            expect(errors).toEqual([])
        })
    }

    test(`deleting a ${kind} on its own page returns to the list`, async ({ page }) => {
        const errors = await setup(page)
        await page.setViewportSize({ width: 390, height: 844 })
        await page.goto(`/manage-properties/${target.property_id}?filter=all`)
        const saw404 = await watchFor404(page)
        await deleteOpenProperty(page, target.client_name)
        await expect(page).toHaveURL(/\/manage-properties\?/)
        await expect(page).not.toHaveURL(new RegExp(target.property_id))
        await expect(rows(page)).toHaveCount(2)
        await expect(page.locator('#status-heading')).toHaveCount(0)
        expect(await saw404()).toBe(false)
        expect(errors).toEqual([])
    })
}

test('deleting the only property shows the empty list', async ({ page }) => {
    const errors = await setup(page, { only: 'p1' })
    await page.goto('/manage-properties?id=p1')
    await deleteOpenProperty(page, draft.client_name)
    await expect(page.getByRole('link', { name: 'Add your first property' })).toBeVisible()
    await expect(page).not.toHaveURL(/p1/)
    await expect(page.locator('#status-heading')).toHaveCount(0)
    expect(errors).toEqual([])
})

test('a failed delete keeps the property selected', async ({ page }) => {
    await setup(page, { deleteStatus: 409 })
    await page.goto('/manage-properties?id=p1')
    await deleteOpenProperty(page, draft.client_name)
    await expect(page.getByText(/Failed to delete property/)).toBeVisible()
    await expect(page.getByRole('heading', { name: draft.client_name, exact: true })).toBeVisible()
    await expect(page).toHaveURL(/id=p1/)
    await expect(rows(page)).toHaveCount(3)
})

for (const path of ['/manage-properties?id=gone', '/manage-properties/gone']) {
    test(`Manage Properties leaves the 404 at ${path}`, async ({ page }) => {
        const errors = await setup(page)
        await page.goto(path)
        await expect(page.locator('#status-heading')).toHaveText("We couldn't find that property")
        await page.locator('.status-actions').getByRole('link', { name: 'Manage Properties' }).click()
        await expect(rows(page)).toHaveCount(3)
        await expect(page.locator('#status-heading')).toHaveCount(0)
        await expect(page).not.toHaveURL(/gone/)
        await expect(page).not.toHaveTitle(/not found/i)
        expect(errors).toEqual([])
    })
}
