import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: './tests/browser', testMatch: 'status-pages.spec.ts', workers: 1, timeout: 60000, use: { baseURL: 'http://127.0.0.1:3000', viewport: { width: 1440, height: 1000 } } })
