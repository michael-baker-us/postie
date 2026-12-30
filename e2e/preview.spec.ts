import type { Page } from '@playwright/test'
import { test, expect } from './test'

const product = 'Get product by ID'
const order = 'Get order by ID'
const update = 'Update product'
const tree = (page: Page, name: string) => page.locator('.tree').getByText(name, { exact: true })
const tab = (page: Page, name: string) => page.locator('.filetab').filter({ hasText: name })
const toggle = (page: Page) => page.locator('footer').getByRole('button', { name: 'Keep tabs open' })

test('Collections reuses one preview tab and keeps existing tabs and the setting across reloads', async ({
  page,
}) => {
  await page.goto('/')
  const preview = page.locator('.filetab.previewTab')
  const tabs = page.locator('.filetab')
  const button = toggle(page)
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await expect(button).toHaveText('')
  await button.hover()
  await expect(page.getByRole('tooltip')).toContainText('Keep tabs open · Off')
  await page.screenshot({
    path: 'test-results/preview-footer.png',
    clip: { x: 0, y: 704, width: 420, height: 196 },
  })
  await tree(page, product).click()
  await expect(preview).toContainText(product)
  await tree(page, 'Get all products').click()
  await expect(tab(page, 'Get all products')).toHaveClass(/current/)
  await tree(page, order).click()
  await expect(preview).toContainText(order)
  await expect(tab(page, product)).toHaveCount(0)
  await expect(tabs).toHaveCount(4)
  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await expect(preview).toContainText(order)
  await page.locator('.tree').filter({ hasText: product }).press('Enter')
  await expect(preview).toContainText(product)
  await expect(tabs).toHaveCount(4)
  await preview.click({ button: 'right' })
  const menu = page.getByRole('dialog', { name: 'Tab options' })
  await page.screenshot({
    path: 'test-results/preview-menu.png',
    clip: { x: 318, y: 30, width: 1122, height: 388 },
  })
  await menu.getByRole('button', { name: 'Keep tabs open' }).click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(preview).toHaveCount(0)
  await tree(page, order).click()
  await expect(tabs).toHaveCount(5)
  await expect(tab(page, product)).toBeVisible()
})

test('the old automatic off setting upgrades once and a new opt-out survives reloads', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('postie.previewTabs', 'false'))
  await page.goto('/')
  const button = toggle(page)
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await button.click()
  await expect(page.getByRole('tooltip')).toContainText('Keep tabs open · On')
  await page.screenshot({
    path: 'test-results/preview-off.png',
    clip: { x: 0, y: 704, width: 420, height: 196 },
  })
  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await tree(page, product).click()
  await tree(page, order).click()
  await expect(page.locator('.filetab')).toHaveCount(5)
  await expect(page.locator('.previewTab')).toHaveCount(0)
  await page.getByLabel('More actions').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Keep tabs open' }).click()
  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
})

test('collapsing the sidebar hides Keep tabs open and preserves both tab preferences', async ({
  page,
}) => {
  await page.goto('/')
  await toggle(page).click()
  const footer = page.locator('footer')
  await footer.getByRole('button', { name: 'Group tabs by collection' }).click()
  const grouping = footer.getByRole('button', { name: 'Group tabs by folder' })
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(toggle(page)).toBeHidden()
  await expect(grouping).toBeVisible()
  await page.getByRole('button', { name: 'Hide navigation rail' }).click()
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(grouping).toBeVisible()
})

test('Keep tabs open reflects saved preferences across Settings, the footer and the tab menu', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('postie.collectionTabMode', JSON.stringify('keep')),
  )
  await page.goto('/')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
  await page.locator('header').getByLabel('Settings', { exact: true }).click()
  const setting = page.getByLabel('Keep tabs open when browsing the sidebar')
  await expect(setting).toBeChecked()
  await setting.uncheck()
  await page.keyboard.press('Escape')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await tree(page, product).click()
  await tab(page, product).click({ button: 'right' })
  const menu = page.getByRole('dialog', { name: 'Tab options' })
  await expect(menu.getByRole('button', { name: 'Keep tabs open' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await menu.getByRole('button', { name: 'Keep this tab open' }).click()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await expect(tab(page, product)).not.toHaveClass(/previewTab/)
})

test('sending and editing keep previews open even after saving', async ({ page }) => {
  await page.goto('/')
  await tree(page, product).click()
  await expect(tab(page, product)).toHaveClass(/previewTab/)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(tab(page, product)).not.toHaveClass(/previewTab/)
  await expect(page.getByText('200 OK')).toBeVisible()
  await tree(page, order).click()
  await expect(tab(page, order)).toHaveClass(/previewTab/)
  const url = page.getByLabel('Request URL')
  const original = await url.inputValue()
  await url.fill(original + '?preview=1')
  await tree(page, update).click()
  await expect(tab(page, order).locator('.dirty')).toBeVisible()
  await tab(page, order).click()
  await expect(url).toHaveValue(original + '?preview=1')
  await url.fill(original)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to local files')).toBeVisible()
  await tree(page, 'Create order').click()
  await expect(tab(page, update)).toHaveCount(0)
  await expect(tab(page, order)).toBeVisible()
  await expect(tab(page, product)).toBeVisible()
  await expect(page.locator('.filetab.previewTab')).toContainText('Create order')
})

test('double-click and Keep this tab open retain requests without editing them', async ({ page }) => {
  await page.goto('/')
  await page.locator('header').getByLabel('Settings', { exact: true }).click()
  await expect(page.getByLabel('Keep tabs open when browsing the sidebar')).not.toBeChecked()
  await page.keyboard.press('Escape')
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
  await tree(page, product).dblclick()
  await expect(tab(page, product)).not.toHaveClass(/previewTab/)
  await tree(page, order).click()
  await tab(page, order).dblclick()
  await expect(tab(page, order)).not.toHaveClass(/previewTab/)
  await tree(page, update).click()
  await tab(page, update).click({ button: 'right' })
  await page.getByRole('button', { name: 'Keep this tab open' }).click()
  await tree(page, 'Create order').click()
  await expect(page.locator('.filetab')).toHaveCount(7)
  await expect(page.locator('.previewTab')).toContainText('Create order')
})

test('pinning or grouping a preview makes it permanent and closing it clears the slot', async ({
  page,
}) => {
  await page.goto('/')
  await tree(page, product).click()
  await tab(page, product).click({ button: 'right' })
  await page.getByRole('button', { name: 'Pin tab', exact: true }).click()
  await tree(page, order).click()
  await tab(page, order).click({ button: 'right' })
  await page.getByRole('button', { name: 'Add tab to new group' }).click()
  await page.getByRole('button', { name: 'Create group' }).click()
  await tree(page, update).click()
  await page.getByLabel('Close ' + update).click()
  await tree(page, 'Create order').click()
  await expect(page.locator('.previewTab')).toContainText('Create order')
  await expect(tab(page, product)).toHaveClass(/pinned/)
  await expect(tab(page, order)).toHaveClass(/grouped/)
  await expect(page.locator('.filetab')).toHaveCount(6)
})

test('a saved single preview upgrades without making it permanent or replacing another rail', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('postie.tabs')) return
    localStorage.setItem(
      'postie.tabs',
      JSON.stringify({ pinned: [], tabs: ['list-orders', 'list-products'], previewId: 'list-products' }),
    )
  })
  await page.goto('/')
  const preview = page.locator('.previewTab')
  await expect(preview).toContainText('Get all products')
  await page.locator('nav').getByText('Environments').click()
  await tree(page, 'Development').click()
  await expect(preview).toContainText('Development')
  await page.reload()
  await page.locator('nav').getByText('Collections').click()
  await tree(page, product).click()
  await expect(preview).toContainText(product)
  await expect(tab(page, 'Get all products')).toHaveCount(0)
  await expect(tab(page, 'Get all orders')).toBeVisible()
  await page.locator('nav').getByText('Environments').click()
  await expect(preview).toContainText('Development')
})
