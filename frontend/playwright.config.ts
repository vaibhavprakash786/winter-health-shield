import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from '@playwright/test'

function pythonExecutable() {
  const candidates = process.platform === 'win32'
    ? [
        path.resolve('..', '.venv', 'Scripts', 'python.exe'),
        path.resolve('.venv', 'Scripts', 'python.exe'),
      ]
    : [
        path.resolve('..', '.venv', 'bin', 'python'),
        path.resolve('.venv', 'bin', 'python'),
      ]
  return candidates.find(candidate => fs.existsSync(candidate)) ?? 'python'
}

export default defineConfig({
  testMatch: '**/*.e2e.ts',
  workers: 1,
  timeout: 60000,
  globalTimeout: 180000,
  reporter: 'list',
  expect: { timeout: 15000 },
  use: {
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:4186',
    actionTimeout: 15000,
    navigationTimeout: 20000,
  },
  webServer: {
    command: `"${pythonExecutable()}" serve.py`,
    env: { WHS_PORT: '4186', WHS_TEST: '1' },
    url: 'http://127.0.0.1:4186',
  },
})
