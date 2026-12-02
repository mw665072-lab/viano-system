import { defineConfig } from '@playwright/test'

// Opt-in real local API/database suite. Start tests.manual.brokerage_server first.
export default defineConfig({
  testDir: './tests/local', workers: 1, timeout: 240_000,
  expect: { timeout: 15_000 }, outputDir: 'test-results-local',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report-local', open: 'never' }]],
  use: { baseURL: 'http://localhost:3101', actionTimeout: 20_000, viewport: { width: 1365, height: 950 },
    trace: 'on', screenshot: 'only-on-failure', video: 'retain-on-failure' },
})
