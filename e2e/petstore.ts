import type { Page } from '@playwright/test'
import { expect } from './test'

export async function tryPetstore(page: Page) {
  await page.getByRole('button', { name: 'Specs', exact: true }).click()
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  const panel = page.getByRole('region', { name: 'API specifications' })
  await expect(panel.getByRole('heading', { name: /Swagger Petstore/ })).toBeVisible()
  await expect(panel.locator('.specOperation')).toHaveCount(19)
  await panel.locator('.specOperation').filter({ hasText: 'Find pet by ID' }).click()
  await panel.getByRole('button', { name: 'Open request', exact: true }).click()
  await expect(page.getByLabel('Request URL')).toHaveValue('{{postieOrigin}}/demo/petstore/pet/:petId')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toContainText('doggie')
}
