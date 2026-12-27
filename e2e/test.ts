import { test as base, expect } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

export { expect }
export const test: typeof base = process.env.POSTIE_COVERAGE
  ? base.extend<{ collect: void }>({
      collect: [
        async ({ context }, use) => {
          // Keep counters across navigations, including a reload initiated by the app.
          await context.addInitScript(() => {
            if (window.top !== window || location.protocol !== 'http:') return
            window.__coverage__ = JSON.parse(sessionStorage.getItem('test-coverage') || '{}')
            addEventListener('pagehide', () => {
              sessionStorage.setItem('test-coverage', JSON.stringify(window.__coverage__))
            })
          })
          await use()
          for (const page of context.pages()) {
            if (page.isClosed()) continue
            const data = await page.evaluate(() => JSON.stringify(window.__coverage__))
            if (data) writeFileSync('coverage/raw/ui-' + randomUUID() + '.json', data)
          }
        },
        { auto: true },
      ],
    })
  : base
