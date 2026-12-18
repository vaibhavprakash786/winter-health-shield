import { defineConfig } from '@playwright/test'

export default defineConfig({
  testMatch: '**/*.e2e.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 15000 },
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:4186' },
  webServer: {
    command: 'python serve.py',
    env: { WHS_PORT: '4186', WHS_TEST: '1' },
    url: 'http://127.0.0.1:4186',
  },
})
