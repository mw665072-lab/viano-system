import { test, expect } from '@playwright/test'

test('recovery succeeds on mobile without persisting credentials', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 823 })
  const calls: string[] = []
  await page.route('**/api/auth/**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    calls.push(name)
    const payload = route.request().postDataJSON()
    if (name === 'forgot-password') return route.fulfill({ json: { success: true, message: 'If an eligible account exists, a verification code has been sent.', recovery_id: 'r'.repeat(43) } })
    if (name === 'verify-reset-code') {
      expect(payload).toEqual({ recovery_id: 'r'.repeat(43), code: '123456' })
      return route.fulfill({ json: { success: true, reset_token: 't'.repeat(43), expires_in: 300 } })
    }
    if (name === 'reset-password') {
      expect(payload.reset_token).toBe('t'.repeat(43))
      expect(payload.new_password).toBe(payload.confirm_password)
      return route.fulfill({ json: { success: true, message: 'Password reset successfully.' } })
    }
    return route.fulfill({ status: 404, json: { detail: 'Not mocked' } })
  })
  await page.goto('/login')
  await page.getByRole('link', { name: /Forgot/ }).click()
  await expect(page).toHaveURL(/\/forgot-password$/)
  await expect(page.getByRole('heading', { name: 'Forgot password?' })).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill('qa@example.com')
  await page.getByRole('button', { name: 'Send verification code' }).click()
  await expect(page.getByRole('button', { name: /Resend code in/ })).toBeDisabled()
  const boxes = page.getByRole('textbox', { name: /^Verification code digit/ })
  await expect(boxes).toHaveCount(6)
  await expect(boxes.first()).toBeFocused()
  await expect(page.getByRole('button', { name: 'Verify code', exact: true })).toBeDisabled()
  await page.keyboard.type('123456')
  await expect(boxes.last()).toHaveValue('6')
  await page.screenshot({ path: 'test-results/recovery-code-mobile.png' })
  await page.getByRole('button', { name: 'Verify code', exact: true }).click()
  await page.getByLabel('New password', { exact: true }).fill('A long unique test passphrase!')
  await page.getByLabel('Confirm password', { exact: true }).fill('A long unique test passphrase!')
  await page.getByRole('button', { name: 'Show password' }).first().click()
  await expect(page.getByLabel('New password', { exact: true })).toHaveAttribute('type', 'text')
  await expect(page.getByText('Password strength: Strong')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).not.toContain('t'.repeat(43))
  await page.getByRole('button', { name: 'Reset password', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Password reset', exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/recovery-mobile.png' })
  await expect(page).toHaveURL(/\/login$/, { timeout: 7000 })
  expect(calls).toEqual(['forgot-password', 'verify-reset-code', 'reset-password'])
})

test('invalid OTP, resend cooldown, mismatch, and broker return path', async ({ page }) => {
  await page.clock.install()
  let invalid = true
  let resets = 0
  await page.route('**/api/auth/**', async route => {
    const name = new URL(route.request().url()).pathname.split('/').pop()
    if (name === 'forgot-password') return route.fulfill({ json: { success: true, recovery_id: 'r'.repeat(43), message: 'Check your email.' } })
    if (name === 'resend-reset-code') return route.fulfill({ json: { success: true, message: 'Check your email.' } })
    if (name === 'verify-reset-code') {
      if (invalid) { invalid = false; return route.fulfill({ status: 400, json: { detail: 'Invalid or expired code.' } }) }
      return route.fulfill({ json: { success: true, reset_token: 't'.repeat(43), expires_in: 300 } })
    }
    resets++
    return route.fulfill({ json: { success: true } })
  })
  await page.goto('/forgot-password?account=broker')
  await expect(page.getByRole('link', { name: 'Back to login' })).toHaveAttribute('href', '/broker/login')
  await page.getByLabel('Email', { exact: true }).fill('qa@example.com')
  await page.getByRole('button', { name: 'Send verification code' }).click()
  const firstBox = page.getByLabel('Verification code digit 1')
  await firstBox.fill('000000')
  await page.getByRole('button', { name: 'Verify code', exact: true }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Invalid or expired code.')
  await expect(firstBox).toHaveValue('')
  await expect(firstBox).toBeFocused()
  await page.clock.fastForward(61000)
  await page.getByRole('button', { name: 'Resend code', exact: true }).click()
  await expect(firstBox).toHaveValue('')
  await firstBox.evaluate(element => {
    const clipboard = new DataTransfer(); clipboard.setData('text', '123456')
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true }))
  })
  await page.getByRole('button', { name: 'Verify code', exact: true }).click()
  await page.getByLabel('New password', { exact: true }).fill('Strong password 123!')
  await page.getByLabel('Confirm password', { exact: true }).fill('Different password 123!')
  await page.getByRole('button', { name: 'Reset password', exact: true }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('Passwords must match.')
  expect(resets).toBe(0)
  await page.screenshot({ path: 'test-results/recovery-desktop.png' })
  await page.clock.fastForward(301000)
  await expect(page.getByText('Your reset token expired. Start again.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset password', exact: true })).toHaveCount(0)
})

test('network failure leaves email step usable', async ({ page }) => {
  await page.route('**/api/auth/forgot-password', route => route.abort('failed'))
  await page.goto('/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill('qa@example.com')
  await page.getByRole('button', { name: 'Send verification code' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Unable to connect')
  await expect(page.getByRole('button', { name: 'Send verification code' })).toBeEnabled()
})
