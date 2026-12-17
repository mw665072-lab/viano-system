import { defineConfig } from '@playwright/test'
export default defineConfig({ testDir: './tests/browser', testMatch: 'agent-auth.spec.ts', outputDir: './test-results/agent-auth', workers: 1, timeout: 45000, use: { baseURL: 'http://localhost:3000', viewport: { width: 1440, height: 1000 }, trace: 'retain-on-failure' } })
