import type { Locator, Page } from '@playwright/test'
export const products = 'Get all products'
export const create = 'Create product'
export const orders = 'Get all orders'

export const rightClick = { button: 'right' } as const
export const tab = (page: Page, name: string) => page.locator('.filetab').filter({ hasText: name })

export async function groupTab(page: Page, entry: string, name: string) {
  await tab(page, entry).click(rightClick)
  await page.getByText('Add tab to new group').click()
  await page.getByLabel('Group name').fill(name)
  await page.getByLabel('Purple', { exact: true }).click()
  await page.getByRole('button', { name: 'Create group' }).click()
  return page.locator('.tabGroup').filter({ hasText: name })
}

export async function groupAction(page: Page, group: Locator, action: string) {
  await group.click(rightClick)
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click()
}

export function tabAction(page: Page, name: string, action: string) {
  return groupAction(page, tab(page, name), action)
}
