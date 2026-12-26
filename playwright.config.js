import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const baseURL = 'http://127.0.0.1:3275'
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: { channel: 'chrome', baseURL, viewport: { width: 1440, height: 900 } },
  webServer: {
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    command: process.env.POSTIE_COVERAGE
      ? 'node --import ./scripts/collect.js server/index.js --dev'
      : process.env.TEST_DEV
        ? 'node server/index.js --dev'
        : 'node server/index.js',
    url: baseURL,
    env: { PORT: '3275', POSTIE_HOME: mkdtempSync(join(tmpdir(), 'postie-ui-')) },
  },
})
