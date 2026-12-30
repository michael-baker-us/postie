import { visibleBox } from './bounds'
import type { Page } from '@playwright/test'
import { choose } from './dropdown'
import { test, expect } from './test'
import { products, create, rightClick, tab, groupTab, groupAction, tabAction } from './tabs'

const indicator = (page: Page, name: string) =>
  page.getByRole('button', { name: 'Show tab for ' + name, exact: true })

test('Collections marks only open tabs and jumps to collection and folder tabs without toggling branches', async ({
  page,
}) => {
  await page.goto('/')
  const tree = page.locator('.tree')
  const collection = 'Storefront API'
  const folder = 'Products'
  await expect(page.locator('.treeTab')).toHaveCount(3)
  await expect(indicator(page, collection)).toHaveCount(0)
  await expect(indicator(page, folder)).toHaveCount(0)
  for (const name of [folder, collection]) {
    await tree.getByText(name, { exact: true }).click(rightClick)
    await page.locator('.menu').getByText('Open', { exact: true }).click()
    await expect(indicator(page, name)).toBeVisible()
  }
  await indicator(page, folder).click()
  await expect(page.locator('.filetab.current')).toContainText(folder)
  await expect(indicator(page, products)).toBeVisible()
  await tree.getByText(folder, { exact: true }).click()
  await expect(indicator(page, products)).toHaveCount(0)
  await indicator(page, collection).click()
  await expect(page.locator('.filetab.current')).toContainText(collection)
  await indicator(page, folder).press('Enter')
  await expect(indicator(page, products)).toHaveCount(0)
  await tree.getByText(folder, { exact: true }).click()
  await tabAction(page, create, 'Pin tab')
  await tree.getByText('Get product by ID', { exact: true }).click()
  await page.mouse.move(5, 5)
  await page.locator('aside').screenshot({ path: 'test-results/open-indicators.png' })
  await page.setViewportSize({ width: 880, height: 720 })
  await page.getByLabel('Toggle theme').click()
  await page.locator('aside').screenshot({ path: 'test-results/open-indicators-narrow.png' })
  const pin = indicator(page, create)
  const before = await visibleBox(pin)
  await pin.hover()
  await expect(page.getByLabel('Actions for ' + create)).toBeVisible()
  expect(await visibleBox(pin)).toEqual(before)
  await pin.click()
  await expect(page.locator('.filetab.current')).toContainText(create)
  await page.getByLabel('Close ' + folder, { exact: true }).click()
  await expect(indicator(page, folder)).toHaveCount(0)
  await expect(indicator(page, collection)).toBeVisible()
})

test('Collections indicators follow previews, collapsed groups, pins, filters and closing tabs', async ({
  page,
}) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await tabAction(page, create, 'Add to Catalog')
  await group.click()
  await groupAction(page, group, 'Pin group')
  await page.reload()
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await expect(indicator(page, products)).toHaveAttribute('data-tip', /Pinned tab/)
  await indicator(page, products).click()
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.filetab.current')).toContainText(products)
  await expect(page.locator('.filetab')).toHaveCount(3)
  const first = 'Get product by ID'
  const second = 'Update product'
  const tree = page.locator('.tree')
  await tree.getByText(first, { exact: true }).click()
  await expect(indicator(page, first)).toHaveAttribute('data-tip', /Preview tab/)
  await tree.getByText(second, { exact: true }).click()
  await expect(indicator(page, first)).toHaveCount(0)
  await indicator(page, second).click()
  await expect(indicator(page, second)).toHaveAttribute('data-tip', /Preview tab/)
  await tabAction(page, second, 'Keep this tab open')
  await expect(indicator(page, second)).toHaveAttribute('data-tip', /Open tab/)
  await page.getByPlaceholder('Filter', { exact: true }).fill('Update product')
  await expect(page.locator('.treeTab')).toHaveCount(1)
  await page.getByPlaceholder('Filter', { exact: true }).clear()
  await tabAction(page, second, 'Close unpinned tabs')
  await expect(page.locator('.treeTab')).toHaveCount(2)
  await groupAction(page, group, 'Close all tabs')
  await page.getByRole('dialog').getByRole('button', { name: 'Close all tabs' }).click()
  await expect(page.locator('.treeTab')).toHaveCount(0)
})

test('sidebar draft markers follow pinned and grouped requests through save and discard', async ({
  page,
}) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  const marker = (name: string) => indicator(page, name).locator('[data-tip="Unsaved changes"]')
  const group = await groupTab(page, products, 'Catalog')
  await groupAction(page, group, 'Pin group')
  await url.fill('{{baseUrl}}/products?draft=1')
  await expect(marker(products)).toBeVisible()
  await expect(indicator(page, products)).toHaveAttribute('data-tip', /Pinned tab · Unsaved changes/)
  await group.click()
  await tab(page, create).click()
  const original = await url.inputValue()
  await url.fill(original + '?draft=2')
  await expect(marker(create)).toBeVisible()
  await expect(marker(products)).toBeVisible()
  await expect(indicator(page, create)).toHaveAccessibleDescription('Unsaved changes')
  await page.mouse.move(3, 3)
  await page.screenshot({
    path: 'test-results/sidebar-drafts.png',
    clip: { x: 65, y: 45, width: 800, height: 430 },
  })
  await url.fill(original)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to local files')).toBeVisible()
  await expect(marker(create)).toHaveCount(0)
  await expect(indicator(page, create)).toBeVisible()
  await marker(products).click()
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await expect(url).toHaveValue('{{baseUrl}}/products?draft=1')
  await tabAction(page, products, 'Close tab')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(marker(products)).toBeVisible()
  await tabAction(page, products, 'Close tab')
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(indicator(page, products)).toHaveCount(0)
  await expect(page.locator('.treeUnsaved')).toHaveCount(0)
})

test('the nearest collapsed branch indicates hidden changes and filtering reveals the draft', async ({
  page,
}) => {
  await page.goto('/')
  const tree = page.locator('.tree')
  const request = 'Get product by ID'
  await tree.getByText(request, { exact: true }).click()
  await page.getByLabel('Request URL').fill('{{baseUrl}}/products/2')
  await expect(indicator(page, request)).toHaveAttribute('data-tip', /Open tab · Unsaved changes/)
  const hidden = page
    .locator('.tree')
    .filter({ has: page.locator('[data-tip="Unsaved changes inside"]') })
  await tree.getByText('Products', { exact: true }).click()
  await expect(hidden).toHaveText('Products')
  await page.locator('footer').getByRole('button', { name: 'Show collections only' }).click()
  await expect(hidden).toHaveText('Storefront API')
  await page.locator('footer').getByRole('button', { name: 'Show all folders' }).click()
  await expect(hidden).toHaveText('Products')
  await page.getByLabel('Toggle theme').click()
  await page.setViewportSize({ width: 880, height: 720 })
  await page.locator('aside').screenshot({ path: 'test-results/sidebar-hidden-drafts.png' })
  await page.getByPlaceholder('Filter', { exact: true }).fill(request)
  await expect(hidden).toHaveCount(0)
  await expect(indicator(page, request).locator('[data-tip="Unsaved changes"]')).toBeVisible()
  await page.getByPlaceholder('Filter', { exact: true }).clear()
  await expect(hidden).toHaveText('Products')
  await tabAction(page, request, 'Close tab')
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(hidden).toHaveCount(0)
})

test('collection, folder and environment drafts have sidebar markers', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Storefront API', 'Products']) {
    await page.locator('.tree').getByText(name, { exact: true }).click(rightClick)
    await page.locator('.menu').getByText('Open', { exact: true }).click()
    await page.locator('.reqTabs').getByText('Scripts').click()
    await choose(page.getByLabel('Add snippet'), 'Set timestamp')
    await expect(indicator(page, name).locator('[data-tip="Unsaved changes"]')).toBeVisible()
  }
  await page.locator('nav').getByText('Environments').click()
  await page.locator('.tree').getByText('Development', { exact: true }).click()
  await page.getByLabel('Value 1', { exact: true }).fill('local edit')
  await expect(page.locator('.tree.selected').locator('[data-tip="Unsaved changes"]')).toBeVisible()
})
