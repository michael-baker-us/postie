export const products = 'Get all products'
export const create = 'Create product'
export const orders = 'Get all orders'

export const rightClick = { button: 'right' }
export const tab = (page, name) => page.locator('.filetab').filter({ hasText: name })

export async function groupTab(page, entry, name) {
  await tab(page, entry).click(rightClick)
  await page.getByText('Add tab to new group').click()
  await page.getByLabel('Group name').fill(name)
  await page.getByLabel('Purple', { exact: true }).click()
  await page.getByRole('button', { name: 'Create group' }).click()
  return page.locator('.tabGroup').filter({ hasText: name })
}

export async function groupAction(page, group, action) {
  await group.click(rightClick)
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click()
}

export function tabAction(page, name, action) {
  return groupAction(page, tab(page, name), action)
}
