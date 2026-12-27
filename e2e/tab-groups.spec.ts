import { visibleBox } from './bounds'
import type { Page } from '@playwright/test'
import { test, expect } from './test'
import { products, create, orders, rightClick, tab, groupTab } from './tabs'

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
  await expect(page.getByLabel('Purple', { exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({
    path: 'test-results/group-editor.png',
    clip: { x: 310, y: 42, width: 780, height: 430 },
  })
  await page.getByLabel('Group name').fill('Store')
  await page.getByLabel('Green', { exact: true }).click()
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
  await page.getByLabel('Close ' + products).click()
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
  await expect(group.locator('[data-tip="Unsaved changes"]')).toBeVisible()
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

async function holdOver(page: Page, from: string, to: string) {
  const start = await visibleBox(tab(page, from))
  const dest = await visibleBox(tab(page, to))
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(dest.x + dest.width / 2, dest.y + dest.height / 2, { steps: 5 })
  await expect(page.getByText('Drop to group', { exact: true })).toBeVisible()
  return dest
}

test('hold and drop creates an editable group, then another hold adds a tab', async ({ page }) => {
  await page.goto('/')
  await holdOver(page, products, create)
  await expect(page.locator('.tabGroupHint')).toContainText(products)
  await expect(page.locator('.groupTarget')).toContainText(create)
  await page.screenshot({
    path: 'test-results/tab-drop.png',
    clip: { x: 312, y: 32, width: 610, height: 136 },
  })
  await page.mouse.up()
  await expect(page.locator('.filetab.grouped span')).toHaveText([create, products])
  const input = page.getByLabel('Group name')
  await expect(input).toBeFocused()
  await input.fill('Catalog')
  await input.press('Enter')
  await expect(page.locator('.tabGroup')).toContainText('Catalog')
  await holdOver(page, orders, products)
  await expect(page.locator('.tabGroupHint')).toContainText('Catalog')
  await page.mouse.up()
  await expect(page.locator('.tabGroup')).toHaveAccessibleName('Catalog tab group, 3 tabs')
  await expect(page.locator('.filetab.current')).toContainText(products)
  await page.reload()
  await expect(page.locator('.tabGroup')).toHaveAccessibleName('Catalog tab group, 3 tabs')
})

test('moving to the edge after a hold reorders, and quick drops pass a group intact', async ({
  page,
}) => {
  await page.goto('/')
  const dest = await holdOver(page, orders, products)
  await page.mouse.move(dest.x + 8, dest.y + dest.height / 2)
  await expect(page.locator('.tabGroupHint')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.locator('.tabGroup')).toHaveCount(0)
  await expect(page.locator('.filetab span')).toHaveText([orders, products, create])
  const group = await groupTab(page, products, 'Catalog')
  await tab(page, create).dragTo(group)
  await tab(page, orders).dragTo(tab(page, create))
  await expect(page.locator('.filetab span')).toHaveText([create, products, orders])
  await expect(group).toHaveAccessibleName('Catalog tab group, 2 tabs')
})

test('dragging keeps targets stable and Shift switches a grouping preview back to reordering', async ({
  page,
}) => {
  await page.goto('/')
  const target = tab(page, create)
  const dest = await holdOver(page, products, create)
  expect(await visibleBox(target)).toEqual(dest)
  // Small movement beyond the entry threshold should not reset an established hold.
  await page.mouse.move(dest.x + dest.width * 0.17, dest.y - 5)
  await expect(target).toHaveClass(/groupTarget/)
  await page.mouse.move(dest.x + dest.width / 2, dest.y + 20)
  await page.keyboard.down('Shift')
  await expect(target).toHaveClass(/insertAfter/)
  await expect(page.locator('.tabGroupHint')).toHaveCount(0)
  await page.screenshot({
    path: 'test-results/tab-insertion.png',
    clip: { x: 312, y: 32, width: 610, height: 136 },
  })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await expect(page.locator('.filetab span')).toHaveText([create, products, orders])
  await expect(page.locator('.tabGroup')).toHaveCount(0)
})

test('insertion marker picks either side of the same tab and Shift bypasses group labels', async ({
  page,
}) => {
  await page.goto('/')
  const source = tab(page, products)
  const dest = await visibleBox(tab(page, orders))
  await source.hover()
  await page.mouse.down()
  await page.mouse.move(dest.x + dest.width - 8, dest.y + 20)
  await expect(tab(page, orders)).toHaveClass(/insertAfter/)
  await page.mouse.move(dest.x + 8, dest.y + 20)
  await expect(tab(page, orders)).toHaveClass(/insertBefore/)
  await page.mouse.up()
  await expect(page.locator('.filetab span')).toHaveText([create, products, orders])
  const group = await groupTab(page, orders, 'Sales')
  await page.keyboard.down('Shift')
  await source.dragTo(group)
  await page.keyboard.up('Shift')
  await expect(group).toHaveAccessibleName('Sales tab group, 1 tab')
  await expect(page.locator('.filetab span')).toHaveText([create, orders, products])
})

test('cancelling a group hover or losing focus clears the drag without committing', async ({ page }) => {
  await page.goto('/')
  await holdOver(page, create, products)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('.moving, .tabGroupHint, .groupTarget')).toHaveCount(0)
  await page.mouse.up()
  await expect(page.locator('.filetab span')).toHaveText([products, create, orders])
  await expect(page.locator('.tabGroup')).toHaveCount(0)
})
