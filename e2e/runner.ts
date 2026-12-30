import type { Page } from '@playwright/test'
export async function newConfiguration(page: Page) {
  const rail = page.locator('nav').getByRole('button', { name: 'Runner', exact: true })
  if ((await rail.getAttribute('aria-current')) !== 'true') await rail.click()
  await page.getByRole('button', { name: 'New runner tab' }).click()
}
