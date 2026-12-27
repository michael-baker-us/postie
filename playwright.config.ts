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
    command: [
      'node --experimental-strip-types --disable-warning=ExperimentalWarning',
      process.env.POSTIE_COVERAGE && '--import ./scripts/collect.ts',
      'server/index.ts',
      (process.env.POSTIE_COVERAGE || process.env.TEST_DEV) && '--dev',
    ]
      .filter(Boolean)
      .join(' '),
    url: baseURL,
    env: { PORT: '3275', POSTIE_HOME: mkdtempSync(join(tmpdir(), 'postie-ui-')) },
  },
})
