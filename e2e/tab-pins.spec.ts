import { visibleBox } from './bounds'
import { test, expect } from './test'
import { products, create, orders, rightClick, tab, groupTab, groupAction, tabAction } from './tabs'

test('pins stay on the left, reorder independently and restore across reloads', async ({ page }) => {
  await page.goto('/')
  await tabAction(page, orders, 'Pin tab')
  await tabAction(page, create, 'Pin tab')
  const pins = page.locator('.filetab.pinned span')
  await expect(pins).toHaveText([orders, create])
  await expect(page.locator('.filetab.current')).toContainText(products)
  await tab(page, create).dragTo(tab(page, orders))
  await expect(pins).toHaveText([create, orders])
  await page.reload()
  await expect(pins).toHaveText([create, orders])
  await page.locator('.tree').getByText(orders, { exact: true }).click()
  await expect(page.locator('.filetab.pinned.current')).toContainText(orders)
  await expect(page.locator('.filetab')).toHaveCount(3)
  await tab(page, orders).click({ button: 'middle' })
  await expect(pins).toHaveCount(2)
  await tabAction(page, create, 'Unpin tab')
  await expect(pins).toHaveText([orders])
  await page.getByLabel('Unpin ' + orders, { exact: true }).click()
  await expect(pins).toHaveCount(0)
  await expect(page.locator('.filetab span')).toHaveText([orders, create, products])
})

test('pinning a group member keeps its edits and protects it from bulk close', async ({ page }) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await tabAction(page, create, 'Add to Catalog')
  await page.getByLabel('Value 2', { exact: true }).fill('31')
  await tabAction(page, products, 'Pin tab')
  await expect(group).toHaveAccessibleName('Catalog tab group, 1 tab')
  await expect(page.locator('.filetab.pinned.current .dirty')).toBeVisible()
  await tabAction(page, orders, 'Close unpinned tabs')
  await expect(page.locator('.filetab span')).toHaveText([products])
  await expect(page.getByLabel('Value 2', { exact: true })).toHaveValue('31')
  await tabAction(page, products, 'Close all tabs')
  const dialog = page.getByRole('dialog', { name: 'Close all tabs?' })
  await expect(dialog).toContainText('pinned tabs')
  await expect(dialog).toContainText('unsaved changes in 1 tab')
  await dialog.getByText('Cancel').click()
  await expect(page.locator('.filetab.pinned')).toHaveCount(1)
  await tabAction(page, products, 'Close all tabs')
  await dialog.getByText('Discard and close').click()
  await expect(page.locator('.filetab')).toHaveCount(0)
})

test('pins remain visible while the regular tab row scrolls', async ({ page }) => {
  await page.goto('/')
  await tabAction(page, products, 'Pin tab')
  await page.setViewportSize({ width: 940, height: 720 })
  const pin = tab(page, products)
  const start = await visibleBox(pin)
  for (let i = 0; i < 4; i++) await page.getByLabel('New request', { exact: true }).click()
  const regular = page.locator('.openTabs:not(.pinnedTabs)')
  await expect.poll(() => regular.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect((await visibleBox(pin)).x).toBe(start.x)
  await expect(pin).toBeInViewport()
  await page.screenshot({
    path: 'test-results/pins.png',
    clip: { x: 262, y: 36, width: 678, height: 90 },
  })
  await pin.click(rightClick)
  await expect(page.getByRole('button', { name: 'Unpin tab', exact: true })).toBeVisible()
  await expect(page.getByText('Add tab to new group')).toHaveCount(0)
})

test('pinning and unpinning a collapsed group preserves the group across reloads', async ({ page }) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await tabAction(page, create, 'Add to Catalog')
  await group.click()
  await groupAction(page, group, 'Pin group')
  await expect(page.locator('.pinnedTabs .tabGroup')).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(page.locator('.pinnedTabs .tabGroup')).toHaveAttribute('aria-expanded', 'false')
  await page.locator('.tree').getByText(create, { exact: true }).click()
  await expect(page.locator('.pinnedTabs .filetab span')).toHaveText([products, create])
  await expect(page.locator('.filetab.current')).toContainText(create)
  await expect(page.locator('.filetab')).toHaveCount(3)
  await page.screenshot({
    path: 'test-results/pinned-group.png',
    clip: { x: 310, y: 28, width: 860, height: 120 },
  })
  await group.click(rightClick)
  await expect(page.getByLabel('Purple', { exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Unpin group', exact: true }).click()
  await expect(page.locator('.pinnedTabs')).toHaveCount(0)
  await expect(page.locator('.filetab.grouped span')).toHaveText([products, create])
  await expect(group).toHaveAttribute('aria-expanded', 'true')
})

test('pinned groups protect hidden drafts and accept new tabs and existing requests', async ({
  page,
}) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await groupAction(page, group, 'Pin group')
  await tab(page, create).click(rightClick)
  await page.getByText('Add to Catalog').click()
  await groupAction(page, group, 'New tab in group')
  await expect(page.locator('.pinnedTabs .filetab span')).toHaveText([
    products,
    create,
    'Untitled Request',
  ])
  const url = page.getByLabel('Request URL')
  await url.fill('http://localhost/group')
  await group.click()
  await tabAction(page, orders, 'Close unpinned tabs')
  await expect(group).toHaveAccessibleName('Catalog tab group, 3 tabs')
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await expect(url).toHaveValue('http://localhost/group')
  await groupAction(page, group, 'Close all tabs')
  await expect(page.getByRole('dialog')).toContainText('unsaved changes in 1 tab')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await groupAction(page, group, 'Ungroup')
  await expect(page.locator('.pinnedTabs .filetab span')).toHaveText([
    products,
    create,
    'Untitled Request',
  ])
  await expect(url).toHaveValue('http://localhost/group')
})

test('reorder a pinned group alongside a pinned tab and close the group separately', async ({
  page,
}) => {
  await page.goto('/')
  const group = await groupTab(page, products, 'Catalog')
  await groupAction(page, group, 'Pin group')
  await tabAction(page, create, 'Pin tab')
  await tabAction(page, orders, 'Pin tab')
  await group.dragTo(tab(page, create))
  await expect(page.locator('.pinnedTabs .filetab span')).toHaveText([create, products, orders])
  await groupAction(page, group, 'Close group')
  const dialog = page.getByRole('dialog', { name: 'Close Catalog?' })
  await dialog.getByRole('button', { name: 'Close group' }).click()
  await expect(group).toHaveCount(0)
  await expect(page.locator('.pinnedTabs .filetab span')).toHaveText([create, orders])
})
