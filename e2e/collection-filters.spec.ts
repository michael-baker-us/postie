import type { Page } from '@playwright/test'
import { expect, test } from './test'

const product = 'Get all products'
const create = 'Create product'
const orders = 'Get all orders'
const details = 'Get product by ID'
const row = (page: Page, name: string) => page.locator('.tree').getByText(name, { exact: true })
const tab = (page: Page, name: string) => page.locator('.filetab').filter({ hasText: name })
const filter = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true })
const button = (page: Page) => page.getByRole('button', { name: 'Filter by tab status' })
const requests = (page: Page) => page.locator('.tree:has(.method) span')
const toggle = async (page: Page, name: string, action: string) => {
  await tab(page, name).click({ button: 'right' })
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click()
}

test('Open, Pinned and Unsaved filters narrow results with text and update live', async ({ page }) => {
  await page.goto('/')
  await toggle(page, product, 'Pin tab')
  await toggle(page, orders, 'Pin tab')
  await page.getByLabel('Request URL').fill('{{baseUrl}}/products?limit=12')
  await tab(page, create).click()
  await page.getByLabel('Request URL').fill('{{baseUrl}}/products/3')
  await button(page).click()
  await filter(page, 'Open').check()
  await expect(requests(page)).toHaveText([product, create, orders])
  await expect(page.locator('.statusOptions small')).toHaveText(['3', '2', '2', '0', '0'])
  await page.screenshot({
    path: 'test-results/collection-filters.png',
    clip: { x: 0, y: 0, width: 430, height: 650 },
  })
  await filter(page, 'Open').uncheck()
  await filter(page, 'Pinned').check()
  await expect(requests(page)).toHaveText([product, orders])
  await filter(page, 'Unsaved').check()
  await expect(requests(page)).toHaveText([product])
  await expect(row(page, 'Storefront API')).toBeVisible()
  await expect(row(page, 'Orders')).toHaveCount(0)
  const input = page.getByPlaceholder('Filter', { exact: true })
  await input.fill('Products')
  await expect(requests(page)).toHaveText([product])
  await input.fill('/products?')
  await expect(requests(page)).toHaveText([product])
  await input.press('Escape')
  await expect(button(page)).toBeFocused()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'false')
  await page.setViewportSize({ width: 760, height: 680 })
  await page.getByLabel('Toggle theme').click()
  await page.screenshot({
    path: 'test-results/collection-filter-chips.png',
    clip: { x: 0, y: 0, width: 328, height: 440 },
  })
  await page.getByRole('button', { name: 'Clear search', exact: true }).click()
  await page.getByRole('button', { name: 'Remove Pinned filter' }).click()
  await expect(requests(page)).toHaveText([product, create])
  await page.getByLabel('Close ' + create, { exact: true }).click()
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(requests(page)).toHaveText([product])
  await toggle(page, product, 'Close tab')
  await page.getByRole('button', { name: 'Discard', exact: true }).click()
  await expect(page.getByText('No matches')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(row(page, details)).toBeVisible()
})

test('filters reveal collapsed group members and leave custom and preset branches intact', async ({
  page,
}) => {
  await page.goto('/')
  await toggle(page, product, 'Add tab to new group')
  await page.getByRole('button', { name: 'Create group' }).click()
  await toggle(page, create, 'Add to Group 1')
  const group = page.locator('.tabGroup')
  await group.click()
  await group.click({ button: 'right' })
  await page.getByRole('button', { name: 'Pin group' }).click()
  await row(page, 'Products').click()
  await button(page).click()
  await filter(page, 'Grouped').check()
  await filter(page, 'Pinned').check()
  await expect(requests(page)).toHaveText([product, create])
  await row(page, create).click()
  await expect(group).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('group', { name: 'Tab status' }).getByText('Clear').click()
  await expect(row(page, create)).toHaveCount(0)
  await expect(row(page, orders)).toBeVisible()
  await page.locator('footer').getByRole('button', { name: 'Show collections only' }).click()
  await filter(page, 'Open').check()
  await expect(requests(page)).toHaveText([product, create, orders])
  await filter(page, 'Open').uncheck()
  await expect(row(page, 'Products')).toHaveCount(0)
  await page.locator('footer').getByRole('button', { name: 'Show all folders' }).click()
  await filter(page, 'Pinned').check()
  await expect(requests(page)).toHaveText([product, create])
  await page
    .locator('footer')
    .getByRole('button', { name: 'Clear filter and restore custom view' })
    .click()
  await expect(filter(page, 'Pinned')).not.toBeChecked()
  await expect(row(page, create)).toHaveCount(0)
  await expect(row(page, orders)).toBeVisible()
})

test('preview and folder status filters do not include unrelated children or affect other sections', async ({
  page,
}) => {
  await page.goto('/')
  await row(page, 'Products').click({ button: 'right' })
  await page.locator('.menu').getByText('Open', { exact: true }).click()
  await row(page, details).click()
  await button(page).click()
  await filter(page, 'Preview').check()
  await expect(requests(page)).toHaveText([details])
  await page.getByLabel('Request URL').fill('{{baseUrl}}/products/1?edit=1')
  await expect(requests(page)).toHaveCount(0)
  await filter(page, 'Preview').uncheck()
  await filter(page, 'Open').check()
  await expect(requests(page)).toHaveText([product, details, create, orders])
  await expect(row(page, 'Update product')).toHaveCount(0)
  await page.locator('nav').getByText('Environments').click()
  await expect(button(page)).toHaveCount(0)
  await expect(row(page, 'Development')).toBeVisible()
  await page.locator('nav').getByText('Collections').click()
  await expect(row(page, 'Update product')).toBeVisible()
  await expect(button(page)).toHaveAttribute('aria-expanded', 'false')
})
