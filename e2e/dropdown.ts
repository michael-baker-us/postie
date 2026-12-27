import type { Locator } from '@playwright/test'
export async function choose(trigger: Locator, name: string) {
  await trigger.click()
  await trigger.page().getByRole('listbox').getByRole('option', { name, exact: true }).click()
}
