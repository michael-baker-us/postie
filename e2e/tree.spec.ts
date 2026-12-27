import { visibleBox } from './bounds'
import type { Page } from '@playwright/test'
import { expect, test } from './test'

const branch = (page: Page, name: string) => page.locator('.tree').getByText(name, { exact: true })
const cycle = (page: Page) => page.locator('footer .collectionView button')
const rows = (page: Page) => page.locator('.tree > span')

test('Settings hides collection tree lines without changing indentation or expanded folders', async ({
  page,
}) => {
  await page.goto('/')
  const settings = page.locator('header').getByLabel('Settings', { exact: true })
  const toggle = page.getByLabel('Show tree lines in Collections')
  const lines = () =>
    page
      .locator('.treeview .branch')
      .evaluateAll(
        (branches) =>
          branches.filter((branch) => getComputedStyle(branch, '::before').content !== 'none').length,
      )
  const positions = () =>
    rows(page).evaluateAll((items) => items.map((item) => item.getBoundingClientRect().x))
  await expect(branch(page, 'Get all products')).toBeVisible()
  const initial = await positions()
  const visible = await lines()
  expect(visible).toBeGreaterThan(1)
  await settings.click()
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  expect(await lines()).toBe(0)
  expect(await positions()).toEqual(initial)
  await page.reload()
  await settings.click()
  await expect(toggle).not.toBeChecked()
  expect(await lines()).toBe(0)
  await toggle.check()
  expect(await lines()).toBe(visible)
})

test('collection view cycles through roots, all nested folders and the saved manual tree', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByText('Import', { exact: true }).click()
  const request = { method: 'GET', url: '{{baseUrl}}' }
  await page.locator('input[type=file]').setInputFiles({
    name: 'mixed.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        info: { name: 'Mixed' },
        item: [
          { name: 'Direct request', request },
          {
            name: 'Archive',
            item: [
              { name: 'Archived request', request },
              { name: 'Older products', item: [] },
            ],
          },
        ],
      }),
    ),
  })
  await expect(branch(page, 'Direct request')).toBeVisible()
  // Loading from disk sorts the newly imported collection into the tree.
  await page.reload()
  await branch(page, 'Archive').click()
  await expect(branch(page, 'Archived request')).toBeVisible()
  const button = cycle(page)
  await branch(page, 'Orders').click()
  await branch(page, 'Authentication').click()
  await expect(branch(page, 'Log in')).toBeVisible()
  const manual = await rows(page).allTextContents()
  const roots = await page.locator('.tree.top > span').allTextContents()
  await expect(button).toHaveAccessibleName('Show collections only')
  await button.click()
  await expect(rows(page)).toHaveText(roots)
  await expect(button).toHaveAccessibleDescription('Collections only')
  await page.locator('.filetab').getByText('Get all orders').click()
  await expect(rows(page)).toHaveText(roots)
  await expect(button).toHaveAccessibleName('Show all folders')
  await button.click()
  await expect(button).toHaveAccessibleDescription('Collections and folders')
  await expect(page.locator('.tree .method')).toHaveCount(0)
  for (const name of ['Products', 'Archive', 'Older products', 'Orders', 'Customers']) {
    await expect(branch(page, name)).toBeVisible()
  }
  await expect(page.locator('.treeview .add-empty')).toHaveCount(0)
  await page.screenshot({
    path: 'test-results/collection-folders.png',
    clip: { x: 0, y: 0, width: 385, height: 900 },
  })
  await page.reload()
  await expect(button).toHaveAccessibleName('Restore custom view')
  await expect(page.locator('.tree .method')).toHaveCount(0)
  await button.press('Enter')
  await expect(rows(page)).toHaveText(manual)
  await expect(button).toHaveAccessibleDescription('Custom view')
  await button.press('Escape')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await expect(page.locator('.filetab.current')).toContainText('Get all orders')
})

test('manual branch changes replace the custom view and Collapse all preserves it', async ({ page }) => {
  await page.goto('/')
  const button = cycle(page)
  await button.click()
  await branch(page, 'Authentication').click()
  await expect(button).toHaveAccessibleName('Show collections only')
  await expect(branch(page, 'Log in')).toBeVisible()
  await expect(branch(page, 'Products')).toHaveCount(0)
  const previous = await rows(page).allTextContents()
  await page.getByLabel('More actions').click()
  await page.getByRole('button', { name: 'Collapse all', exact: true }).click()
  await expect(branch(page, 'Log in')).toHaveCount(0)
  await button.click()
  await button.click()
  await expect(rows(page)).toHaveText(previous)
  await button.click()
  await button.click()
  await branch(page, 'Products').click()
  await expect(branch(page, 'Get all products')).toBeVisible()
  await expect(branch(page, 'Get all orders')).toHaveCount(0)
  await expect(button).toHaveAccessibleName('Show collections only')
  await page.reload()
  await expect(branch(page, 'Get all products')).toBeVisible()
  await expect(branch(page, 'Get all orders')).toHaveCount(0)
})

test('filtering reveals requests temporarily and the view control fits the narrow footer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 670 })
  await page.goto('/')
  const button = cycle(page)
  await button.click()
  await button.click()
  await page.getByLabel('Toggle theme').click()
  const filter = page.getByPlaceholder('Filter', { exact: true })
  await filter.fill('Get all orders')
  await branch(page, 'Get all orders').click()
  await filter.clear()
  await expect(page.locator('.tree .method')).toHaveCount(0)
  await expect(branch(page, 'Orders')).toBeVisible()
  await button.hover()
  await page.screenshot({
    path: 'test-results/collection-narrow.png',
    clip: { x: 0, y: 0, width: 365, height: 670 },
  })
  await expect(page.locator('.sideTitle .collectionView')).toHaveCount(0)
  expect(await page.locator('footer').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
  const tip = await visibleBox(page.getByRole('tooltip'))
  expect(tip.y + tip.height).toBeLessThan((await visibleBox(button)).y)
  await filter.fill('Products')
  await expect(button).toHaveAccessibleName('Clear filter and restore custom view')
  await button.click()
  await expect(filter).toHaveValue('')
  await expect(branch(page, 'Get all products')).toBeVisible()
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(button).toHaveCount(0)
  await page.getByRole('button', { name: 'Hide navigation rail' }).click()
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect(button).toHaveAccessibleName('Show collections only')
  await page.locator('nav').getByText('Environments').click()
  await expect(button).toHaveCount(0)
  await page.locator('nav').getByText('Collections').click()
  await expect(button).toHaveAccessibleName('Show collections only')
})

test('sidebar action menus fit their labels and stay near the selected row', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const menu = page.locator('.menu.fixed')
  for (const name of ['Storefront API', 'Products', 'Get all products']) {
    const trigger = page.getByRole('button', { name: 'Actions for ' + name, exact: true })
    await trigger.click()
    const anchor = await visibleBox(trigger)
    const bounds = await visibleBox(menu)
    expect(bounds.width).toBeLessThanOrEqual(name === 'Storefront API' ? 180 : 150)
    expect(bounds.height).toBeLessThanOrEqual(320)
    expect(bounds.x + bounds.width).toBeCloseTo(anchor.x + anchor.width, 0)
    expect(bounds.y).toBeGreaterThanOrEqual(anchor.y + anchor.height)
    await page.screenshot({
      path: 'test-results/actions-' + name.toLowerCase().replaceAll(' ', '-') + '.png',
      clip: { x: 64, y: 46, width: 360, height: 525 },
    })
    expect(
      await menu.evaluate((element) =>
        Array.from(element.querySelectorAll('button')).every(
          (button) => button.scrollWidth <= button.clientWidth,
        ),
      ),
    ).toBe(true)
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
  }
  await page.setViewportSize({ width: 760, height: 490 })
  await branch(page, 'Get all orders').click({ button: 'right' })
  const bounds = await visibleBox(menu)
  expect(bounds.y).toBeGreaterThanOrEqual(8)
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(482)
  await menu.getByText('Rename', { exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})
