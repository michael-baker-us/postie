import type { Page } from '@playwright/test'
export async function newConfiguration(page: Page) {
  const rail = page.locator('nav').getByRole('button', { name: 'Runner', exact: true })
  if ((await rail.getAttribute('aria-current')) !== 'true') await rail.click()
  await page.locator('aside').getByRole('button', { name: 'New configuration' }).click()
}
