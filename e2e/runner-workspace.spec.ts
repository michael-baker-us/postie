import type { Page, Locator } from '@playwright/test'
import { test, expect } from './test'
import { choose } from './dropdown'
import { newConfiguration } from './runner'

const button = (page: Page | Locator, name: string) => page.getByRole('button', { name, exact: true })
const runner = (page: Page) => page.getByRole('region', { name: 'Collection Runner' })

test('Runner is a workspace tab with a searchable configuration sidebar and history shortcuts', async ({
  page,
}) => {
  await page.goto('/')
  const panel = runner(page)
  const sidebar = page.locator('aside')
  const iterations = panel.getByLabel('Iterations', { exact: true })
  const folder = panel.getByLabel('Folder', { exact: true })
  const create = async (name: string, scope: string) => {
    await choose(panel.getByLabel('Collection', { exact: true }), 'Storefront API')
    await choose(folder, scope)
    await button(panel, 'Save configuration').click()
    await panel.getByLabel('Configuration name').fill(name)
    await button(panel, 'Save').click()
    await expect(button(sidebar, name)).toHaveAttribute('aria-current', 'true')
  }
  await button(page.locator('nav'), 'Runner').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.filetab[data-tool="Runner"]')).toHaveCount(0)
  await button(sidebar, 'New configuration').click()
  await expect(panel).toBeVisible()
  await create('Catalog checks', 'Products')
  await button(sidebar, 'New configuration').click()
  await expect(folder).toBeDisabled()
  await create('Checkout checks', 'Orders')
  const filter = sidebar.getByPlaceholder('Filter configurations')
  await filter.fill('products')
  await expect(button(sidebar, 'Checkout checks')).toHaveCount(0)
  await button(sidebar, 'Catalog checks').click()
  await expect(folder).toHaveText('Products')
  await filter.fill('not found')
  await expect(sidebar).toContainText('No matching configurations')
  await filter.press('Escape')
  await iterations.fill('7')
  await button(sidebar, 'Run history for Catalog checks').click()
  await expect(panel).toContainText('No runs recorded')
  await button(panel, 'Back').click()
  await expect(iterations).toHaveValue('7')
  await button(page.locator('nav'), 'Collections').click()
  await expect(panel).toBeHidden()
  await expect(page.getByLabel('Request URL')).toBeVisible()
  await button(page.locator('nav'), 'Runner').click()
  await expect(iterations).toHaveValue('7')
  await button(page, 'Close Catalog checks').click()
  await button(page.getByRole('dialog'), 'Discard').click()
  await expect(panel).toBeVisible()
  await expect(folder).toHaveText('Orders')
  await page.reload()
  await expect(page.locator('.filetab.current')).toContainText('Checkout checks')
  await button(sidebar, 'Checkout checks').click()
  await expect(folder).toHaveText('Orders')
  await button(panel, 'Delete configuration').click()
  await button(panel, 'Delete').click()
  await expect(button(sidebar, 'Checkout checks')).toHaveCount(0)
})

test('an in-flight run survives tab changes and cannot be replaced or accidentally closed', async ({
  page,
}) => {
  await page.goto('/')
  await newConfiguration(page)
  const panel = runner(page)
  await choose(panel.getByLabel('Collection', { exact: true }), 'Storefront API')
  const gate = Promise.withResolvers<void>()
  await page.route('**/api/run', async (route) => {
    await gate.promise
    await route.continue()
  })
  await button(panel, 'Run Storefront API').click()
  await expect(button(panel, 'Stop')).toBeVisible()
  await expect(button(page, 'Close New configuration')).toBeDisabled()
  await button(page.locator('aside'), 'New configuration').click()
  await expect(page.locator('.filetab')).toHaveCount(2)
  await choose(panel.getByLabel('Collection', { exact: true }), 'Authentication')
  await expect(button(panel, 'Run Authentication')).toBeDisabled()
  await page.locator('.filetab').filter({ hasText: 'Running' }).click()
  await expect(button(panel, 'Stop')).toBeVisible()
  await page.locator('nav').getByRole('button', { name: 'Collections' }).click()
  await page.locator('.filetab').filter({ hasText: 'Get all products' }).click()
  await expect(page.getByLabel('Request URL')).toBeVisible()
  await expect(panel).toBeHidden()
  gate.resolve()
  await button(page, 'Runner').click()
  await expect(page.getByLabel('Request URL')).toHaveCount(0)
  await expect(panel.getByText('Run complete')).toBeVisible()
  await expect(panel.locator('.runItem')).toHaveCount(10)
})

test('a background configuration follows collection edits without selecting new requests', async ({
  page,
}) => {
  await page.goto('/')
  await newConfiguration(page)
  const panel = runner(page)
  await choose(panel.getByLabel('Collection', { exact: true }), 'Storefront API')
  await choose(panel.getByLabel('Folder', { exact: true }), 'Products')
  await panel.getByLabel('GET Get product by ID').press('Alt+ArrowUp')
  await button(page.locator('nav'), 'Collections').click()
  const list = page.locator('aside')
  await list.getByText('Get all products', { exact: true }).click({ button: 'right' })
  await button(page.locator('.treeMenu'), 'Duplicate').click()
  await expect(list.getByText('Get all products Copy')).toBeVisible()
  try {
    await button(page.locator('nav'), 'Runner').click()
    await expect(panel.locator('.runRow label span').first()).toHaveText('Get product by ID')
    const added = panel.getByRole('checkbox', { name: 'GET Get all products Copy', exact: true })
    await expect(added).toBeVisible()
    await expect(added).not.toBeChecked()
  } finally {
    await button(page.locator('nav'), 'Collections').click()
    await button(page, 'Undo').click()
    await expect(list.getByText('Get all products Copy')).toHaveCount(0)
  }
})

test('opening a configuration closes the capture panel and keyboard actions target the runner', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Capture value').click()
  await expect(page.locator('#capture-panel')).toBeVisible()
  await newConfiguration(page)
  await expect(page.locator('#capture-panel')).toHaveCount(0)
  const panel = runner(page)
  await choose(panel.getByLabel('Collection', { exact: true }), 'Authentication')
  await page.keyboard.press('Control+s')
  await panel.getByLabel('Configuration name').fill('Account checks')
  await page.keyboard.press('Control+s')
  await expect(button(page.locator('aside'), 'Account checks')).toBeVisible()
  await page.keyboard.press('Control+Enter')
  await expect(panel.getByText('Run complete')).toBeVisible()
  await expect(panel.locator('.runItem')).toHaveCount(2)
})

test('Runner and Specs have independent empty strips until opened, including after refresh', async ({
  page,
}) => {
  await page.goto('/')
  const rail = page.locator('nav')
  const url = page.getByLabel('Request URL')
  const original = await url.inputValue()
  const tabs = page.locator('.tabstrip .filetab')
  const names = await tabs.allTextContents()
  await expect(rail.locator('button')).toHaveText([
    'Collections',
    'Environments',
    'Runner',
    'Specs',
    'History',
  ])
  for (const section of ['Runner', 'Specs']) {
    await button(rail, section).click()
    await expect(page.locator('.filetab[data-tool]')).toHaveCount(0)
    await expect(url).toHaveCount(0)
    await page.reload()
    await expect(button(rail, section)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('.filetab[data-tool]')).toHaveCount(0)
    await expect(tabs).toHaveCount(0)
    await expect(url).toHaveCount(0)
  }
  const petstore = page.locator('aside').getByRole('button', { name: /Swagger Petstore/ })
  await expect(petstore).toBeVisible()
  await expect(petstore).not.toHaveAttribute('aria-current', 'true')
  await petstore.click()
  await expect(page.locator('.filetab[data-tool="Specs"]')).toHaveAttribute('aria-current', 'true')
  await button(rail, 'Runner').click()
  await expect(page.locator('.filetab[data-tool="Specs"]')).toHaveCount(0)
  await expect(page.locator('.filetab[data-tool="Runner"]')).toHaveCount(0)
  await button(rail, 'Collections').click()
  await expect(tabs).toHaveText(names)
  await expect(url).toHaveValue(original)
})

test('closing the last Runner or Specs tab keeps its rail selected across reloads', async ({ page }) => {
  await page.goto('/')
  const rail = page.locator('nav')
  await button(rail, 'History').click()
  await newConfiguration(page)
  await page.reload()
  await expect(button(rail, 'Runner')).toHaveAttribute('aria-current', 'true')
  await expect(runner(page)).toBeVisible()
  await expect(button(page.locator('aside'), 'New configuration')).toBeVisible()

  await button(rail, 'Specs').click()
  await expect(runner(page)).toBeHidden()
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  await expect(button(page, 'Close New configuration')).toHaveCount(0)
  await button(rail, 'Runner').click()
  await button(page, 'Close New configuration').click()
  await expect(button(rail, 'Runner')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('heading', { name: 'Runner' })).toBeVisible()
  await page.reload()
  await expect(button(rail, 'Runner')).toHaveAttribute('aria-current', 'true')
  await button(rail, 'Specs').click()
  await page.reload()
  await expect(button(rail, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('region', { name: 'API specifications' })).toBeVisible()
  await expect(runner(page)).toHaveCount(0)
  await page.locator('.filetab [aria-label^="Close Swagger Petstore"]').click()
  await expect(button(rail, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('heading', { name: 'Specs' })).toBeVisible()
  await page.reload()
  await expect(button(rail, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.filetab[data-tool="Specs"]')).toHaveCount(0)
})
