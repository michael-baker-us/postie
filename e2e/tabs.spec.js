import { test, expect } from '@playwright/test'

const products = 'Get all products'
const create = 'Create product'
const orders = 'Get all orders'

test('dragging open tabs in either direction preserves selection, response and local order', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const tabs = page.locator('.filetab')
  const names = tabs.locator('span')
  const active = page.locator('.filetab.current')
  await expect(names).toHaveText([products, create, orders])
  await tabs.last().dragTo(tabs.first())
  await expect(names).toHaveText([orders, products, create])
  await expect(active).toContainText(products)
  await tabs.nth(1).dragTo(tabs.last())
  await expect(names).toHaveText([orders, create, products])
  await expect(active).toContainText(products)
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.reload()
  await expect(names).toHaveText([orders, create, products])
  await expect(active).toContainText(products)

  await page.getByLabel('Value 2', { exact: true }).fill('13')
  await active.dragTo(tabs.first())
  await expect(names).toHaveText([products, orders, create])
  await expect(active.locator('.dirty')).toBeVisible()
  await expect(page.getByLabel('Value 2', { exact: true })).toHaveValue('13')
  await tabs.last().click()
  await expect(active).toContainText(create)
  await page.getByTitle('Close ' + create).click()
  await tabs.last().click({ button: 'middle' })
  await expect(names).toHaveText([products])
  await expect(page.getByLabel('Value 2', { exact: true })).toHaveValue('13')
})

test('drag preview cancels on Escape or dropping outside the tab row', async ({ page }) => {
  await page.goto('/')
  const tabs = page.locator('.filetab')
  const row = page.locator('.openTabs')
  const first = await tabs.first().boundingBox()
  const last = await tabs.last().boundingBox()
  const y = first.y + first.height / 2
  await page.mouse.move(last.x + last.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(first.x + 40, y, { steps: 10 })
  await expect(row.locator('.moving')).toContainText(orders)
  await expect(tabs.locator('span')).toHaveText([products, create, orders])
  await row.screenshot({ path: 'test-results/moving-tab.png' })
  await page.keyboard.press('Escape')
  await expect(row.locator('.moving')).toHaveCount(0)
  await page.mouse.up()
  await tabs.last().dragTo(page.getByLabel('Request URL'))
  await expect(tabs.locator('span')).toHaveText([products, create, orders])
  await expect(row.locator('.current')).toContainText(products)
})

test('dragging near the edge scrolls an overflowing tab strip', async ({ page }) => {
  await page.goto('/')
  await page.setViewportSize({ width: 940, height: 740 })
  const row = page.locator('.openTabs')
  const tabs = row.locator('.filetab')
  for (let index = 0; index < 3; index++) await page.getByTitle('New request', { exact: true }).click()
  await row.evaluate((el) => {
    el.scrollLeft = 0
  })
  const start = await tabs.first().boundingBox()
  const bounds = await row.boundingBox()
  const y = bounds.y + bounds.height / 2
  await page.mouse.move(start.x + start.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width - 3, y)
  await expect
    .poll(() => row.evaluate((el) => el.scrollWidth - el.clientWidth - el.scrollLeft))
    .toBeLessThan(2)
  await page.mouse.up()
  await expect(tabs.last()).toContainText(products)
  await expect(row.locator('.current')).toContainText('Untitled Request')
  await expect(row.locator('.dirty')).toHaveCount(3)
})

const rightClick = { button: 'right' }
const tab = (page, name) => page.locator('.filetab').filter({ hasText: name })

async function groupTab(page, entry, name) {
  await tab(page, entry).click(rightClick)
  await page.getByText('Add tab to new group').click()
  await page.getByLabel('Group name').fill(name)
  await page.getByTitle('Purple', { exact: true }).click()
  await page.getByRole('button', { name: 'Create group' }).click()
  return page.locator('.tabGroup').filter({ hasText: name })
}

test('create, style, collapse, restore and ungroup tabs without closing requests', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const group = await groupTab(page, products, 'Catalog')
  await tab(page, create).click(rightClick)
  await page.getByText('Add to Catalog').click()
  await expect(group).toHaveAccessibleName('Catalog tab group, 2 tabs')
  await expect(page.locator('.filetab.grouped span')).toHaveText([products, create])
  await group.click()
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.filetab span')).toHaveText([orders])
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.reload()
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await page.locator('.tree').getByText(create, { exact: true }).click()
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.filetab.current')).toContainText(create)
  await group.click(rightClick)
  await expect(page.getByTitle('Purple', { exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({
    path: 'test-results/group-editor.png',
    clip: { x: 310, y: 42, width: 780, height: 430 },
  })
  await page.getByLabel('Group name').fill('Store')
  await page.getByTitle('Green', { exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  const renamed = page.locator('.tabGroup')
  await expect(renamed).toContainText('Store')
  await tab(page, create).click(rightClick)
  await page.getByText('Remove from group').click()
  await expect(page.locator('.filetab.grouped span')).toHaveText([products])
  await renamed.click(rightClick)
  await page.getByText('Ungroup', { exact: true }).click()
  await expect(renamed).toHaveCount(0)
  await expect(page.locator('.filetab span')).toHaveText([products, create, orders])
})

test('drag tabs between groups, move the entire group and drop onto a collapsed label', async ({
  page,
}) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await tab(page, create).dragTo(group)
  await expect(page.locator('.filetab.grouped span')).toHaveText([create, products])
  await group.dragTo(tab(page, orders))
  await expect(page.locator('.filetab span')).toHaveText([orders, create, products])
  await tab(page, create).dragTo(tab(page, orders))
  await expect(page.locator('.filetab.grouped span')).toHaveText([products])
  await group.click()
  await tab(page, orders).dragTo(group)
  await expect(page.locator('.filetab.grouped span')).toHaveText([orders, products])
  const other = await groupTab(page, create, 'Drafts')
  await tab(page, orders).dragTo(other)
  await expect(other).toHaveAccessibleName('Drafts tab group, 2 tabs')
  await expect(group).toHaveAccessibleName('Catalog tab group, 1 tab')
  await tab(page, products).dragTo(group)
  await expect(tab(page, products)).toBeVisible()
  await page.getByTitle('Close ' + products).click()
  await expect(group).toHaveCount(0)
  await expect(page.locator('.filetab span')).toHaveText([orders, create])
})

test('closing a group protects unsaved tabs and leaves other tabs open', async ({ page }) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await group.click(rightClick)
  await page.getByText('New tab in group').click()
  await expect(page.locator('.filetab.grouped.current')).toContainText('Untitled Request')
  await page.getByLabel('Request URL').fill('http://localhost/test')
  await group.click()
  await expect(group.getByTitle('Unsaved changes')).toBeVisible()
  await group.click(rightClick)
  await page.getByText('Close group', { exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('unsaved changes in 1 tab')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByLabel('Request URL')).toHaveValue('http://localhost/test')
  await group.click(rightClick)
  await page.getByText('Close group', { exact: true }).click()
  await page.getByRole('button', { name: 'Discard and close' }).click()
  await expect(group).toHaveCount(0)
  await expect(page.locator('.filetab span')).toHaveText([create, orders])
  await expect(page.locator('.filetab.current')).toHaveCount(1)
})
