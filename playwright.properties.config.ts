import { defineConfig } from '@playwright/test'
export default defineConfig({testDir:'./tests/browser',workers:1,timeout:120000,expect:{timeout:20000},use:{baseURL:'http://127.0.0.1:3000',trace:'retain-on-failure'},outputDir:'test-results-local/properties'})
