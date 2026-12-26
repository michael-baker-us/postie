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
