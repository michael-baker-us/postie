import type { Page } from '@playwright/test'
import { test as base, expect } from './test'

export { expect }
export async function api(page: Page, action: string, data?: unknown) {
  const headers = {
    origin: new URL(page.url()).origin,
    'x-postie': 'local',
    'sec-fetch-site': 'same-origin',
  }
  const response = await page.request.post('/api/' + action, { headers, data })
  expect(response.ok()).toBeTruthy()
  return response.json()
}

// Tests share a temporary server. Restore saved collections and environments
// so generated folders can't change the labels in later tab grouping tests.
export const test = base.extend<{ initial: import('../src/model').Workspace }>({
  initial: [
    async ({ page }, use) => {
      const loaded = page.waitForResponse('**/api/load')
      await page.goto('/')
      const initial = await (await loaded).json()
      await use(initial)
      const current = await api(page, 'load')
      if (current.revision !== initial.revision)
        await api(page, 'save', { ...initial, revision: current.revision })
    },
    { auto: true },
  ],
})
