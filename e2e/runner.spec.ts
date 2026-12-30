import type { Page } from '@playwright/test'
import { newConfiguration } from './runner'
import { expect, test } from './test'
import { choose } from './dropdown'

const row = (page: Page, id: string) => page.locator(`.runRow[data-tree-id="${id}"]`)
const openRunner = async (page: Page) => {
  await newConfiguration(page)
  await choose(page.getByRole('combobox', { name: 'Collection', exact: true }), 'Storefront API')
}
const run = (page: Page) => page.getByRole('button', { name: 'Run Storefront API' })
const check = (page: Page, name: string) =>
  page.getByRole('region', { name: 'Collection Runner' }).getByRole('checkbox', { name, exact: true })

test('run order follows dragged folders and requests through rerun and configure without saving', async ({
  page,
  baseURL,
}) => {
  const loaded = page.waitForResponse('**/api/load')
  await page.goto('/')
  const initial = await (await loaded).json()
  await openRunner(page)
  const folders = page.locator('.runFolder button')
  await expect(folders).toHaveText(['Products', 'Orders', 'Customers'])
  await check(page, 'Include Orders').uncheck()
  await check(page, 'DELETE Delete product').uncheck()
  await expect(check(page, 'Include Products')).toHaveJSProperty('indeterminate', true)
  await row(page, 'customers').getByRole('button').click()
  await expect(row(page, 'list-customers')).toBeHidden()
  await row(page, 'customers').dragTo(row(page, 'products'))
  await expect(folders).toHaveText(['Customers', 'Products', 'Orders'])
  await row(page, 'list-products').dragTo(row(page, 'create-product'))
  await expect(page.locator('.runRow label span').nth(2)).toHaveText('Get all products')
  await page
    .getByRole('region', { name: 'Collection Runner' })
    .screenshot({ path: 'test-results/runner.png' })
  for (const button of [run(page), page.getByRole('button', { name: 'Rerun' })]) {
    await button.click()
    await expect(page.getByText('Run complete')).toBeVisible()
    await expect(page.locator('.runItem')).toHaveCount(6)
    await expect(page.locator('.runItem')).toContainText([
      'Get all customers',
      'Get customer by ID',
      'Get product by ID',
      'Create product',
      'Get all products',
      'Update product',
    ])
  }
  await page.getByRole('button', { name: 'Configure run' }).click()
  await expect(folders.first()).toHaveText('Customers')
  await expect(row(page, 'list-customers')).toBeHidden()
  await expect(check(page, 'DELETE Delete product')).not.toBeChecked()
  await expect(row(page, 'list-products').locator('.runCount')).toHaveText('5')
  await page.getByRole('button', { name: 'Reset order' }).click()
  await expect(folders.first()).toHaveText('Products')
  await expect(row(page, 'list-products').locator('.runCount')).toHaveText('1')
  await expect(check(page, 'Include Orders')).not.toBeChecked()
  await row(page, 'products').dragTo(row(page, 'orders'))
  await expect(folders.first()).toHaveText('Orders')
  await page.keyboard.press('Escape')
  await openRunner(page)
  await expect(folders).toHaveText(['Products', 'Orders', 'Customers'])
  await expect(check(page, 'Include Orders')).toBeChecked()
  const headers = { origin: baseURL!, 'sec-fetch-site': 'same-origin', 'x-postie': 'local' }
  const saved = await (await page.request.post('/api/load', { headers })).json()
  expect(saved.collections).toEqual(initial.collections)
  expect(saved.revision).toEqual(initial.revision)
})

test('nested run groups keep their original script scope across folders and iterations', async ({
  page,
}) => {
  await page.route('**/api/load', async (route) => {
    const response = await route.fetch({
      headers: {
        ...route.request().headers(),
        origin: new URL(route.request().url()).origin,
        'sec-fetch-site': 'same-origin',
      },
    })
    const ws = await response.json()
    ws.example = false
    const store = ws.collections.find((c: { id: string }) => c.id === 'store')
    const [products, orders, customers] = store.item
    store.item = [products, orders]
    products.item = [customers]
    customers.item = customers.item.slice(0, 1)
    orders.item = orders.item.slice(0, 1)
    const event = (listen: string, code: string) => [
      { listen, script: { type: 'text/javascript', exec: [code] } },
    ]
    products.event = event('prerequest', 'pm.variables.set("fromProducts", true)')
    customers.item[0].event = event(
      'test',
      'pm.test("original folder scope",()=>pm.expect(pm.variables.get("fromProducts")).to.eql(true))',
    )
    await route.fulfill({ json: ws })
  })
  await page.goto('/')
  await openRunner(page)
  await expect(row(page, 'products').locator('..').locator('.runFolder button')).toHaveText([
    'Products',
    'Customers',
  ])
  await check(page, 'Include Products').uncheck()
  await expect(check(page, 'GET Get all customers')).not.toBeChecked()
  await check(page, 'Include Products').check()
  await row(page, 'list-customers').dragTo(row(page, 'orders'))
  await expect(row(page, 'orders').locator('..').locator('label span')).toHaveText([
    'Get all orders',
    'Get all customers',
  ])
  await page.getByLabel('Iterations', { exact: true }).fill('2')
  await run(page).click()
  await expect(page.getByText('Run complete')).toBeVisible()
  await expect(page.locator('.runItem')).toContainText([
    'Get all orders',
    'Get all customers',
    'Get all orders',
    'Get all customers',
  ])
  await expect(page.getByText('2 passed', { exact: true })).toBeVisible()
})

test('escape cancels the drag, keyboard reorders siblings and switching scope clears the plan', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 535 })
  await page.goto('/')
  await openRunner(page)
  const first = row(page, 'list-products')
  await first.hover()
  await page.mouse.down()
  await row(page, 'get-product').hover()
  await expect(page.locator('.sequence .treeDragPreview')).toBeVisible()
  await page.screenshot({ path: 'test-results/runner-drag.png' })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.sequence .treeDragPreview')).toBeHidden()
  await expect(first.locator('.runCount')).toHaveText('1')
  await first.getByRole('checkbox').press('Alt+ArrowDown')
  await expect(first.locator('.runCount')).toHaveText('2')
  await choose(page.getByRole('combobox', { name: 'Folder', exact: true }), 'Products')
  await expect(first.locator('.runCount')).toHaveText('1')
  await expect(page.locator('.runFolder')).toHaveCount(0)
  await check(page, 'Select all requests').uncheck()
  await expect(page.getByRole('button', { name: 'Run Products' })).toBeDisabled()
})

test('run summary shows the sent request, response, tests and headers by iteration', async ({
  page,
}) => {
  await page.goto('/')
  await openRunner(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  await check(page, 'Include Orders').uncheck()
  await check(page, 'Include Customers').uncheck()
  await dialog.getByLabel('Iterations', { exact: true }).fill('2')
  await run(page).click()
  await expect(dialog.getByText('Run complete')).toBeVisible()
  const inspector = dialog.locator('.runInspector')
  const tab = (name: string) => inspector.getByRole('button', { name, exact: true })
  await expect(dialog.locator('.runIteration')).toHaveText(['Iteration 1', 'Iteration 2'])
  await expect(inspector.locator('.cm-content')).toContainText('Wireless Headphones')
  await dialog.screenshot({ path: 'test-results/runner-summary.png' })
  await tab('Headers').click()
  await expect(inspector.locator('.headerlist')).toContainText(/content-type/i)
  await tab('Tests').click()
  await expect(inspector.getByText('PASS', { exact: true })).toHaveCount(2)
  await dialog.locator('.runItem').filter({ hasText: 'Create product' }).last().click()
  await tab('Request').click()
  await expect(inspector.locator('.sentUrl')).toContainText('/demo/products')
  await expect(inspector.locator('.cm-content')).toContainText('Travel Pouch')
  await tab('Raw').click()
  await tab('Search request').click()
  await expect(inspector.getByLabel('Find in request')).toBeVisible()
  await expect(inspector.getByLabel('Toggle replace')).toHaveCount(0)
  await inspector.getByRole('button', { name: /Request headers/ }).click()
  await expect(inspector.locator('.headerlist')).toContainText('Accept')
  await dialog.getByRole('button', { name: /Failed 0/i }).click()
  await expect(dialog.getByText('No matching requests.')).toBeVisible()
  await dialog.getByRole('button', { name: /Passed 10/i }).click()
  await expect(dialog.locator('.runItem')).toHaveCount(10)
})

test('choose which requests and responses to inspect independently of run selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 535 })
  await page.goto('/')
  await page.getByLabel('Toggle theme').click()
  await openRunner(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  const inspector = dialog.locator('.runInspector')
  await check(page, 'Select all requests').uncheck()
  await check(page, 'POST Create product').check()
  await check(page, 'GET Get all products').check()
  await choose(dialog.getByLabel('Request details', { exact: true }), 'Selected requests')
  await choose(dialog.getByLabel('Response details', { exact: true }), 'Selected requests')
  await check(page, 'Keep request details for Create product').check()
  await check(page, 'Keep response details for Get all products').check()
  await dialog.screenshot({ path: 'test-results/runner-options.png' })
  const completed = page.waitForResponse('**/api/run')
  await run(page).click()
  await expect(dialog.getByText('Run complete')).toBeVisible()
  const [first, second] = (await (await completed).text())
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line).result)
  expect(first.requestDetails).toBeUndefined()
  expect(second.requestDetails.body).toContain('Travel Pouch')
  expect(second.headers).toEqual([])
  expect(second.body).toBe('')
  await expect(dialog.locator('.runItem')).toHaveCount(2)
  await expect(inspector.locator('.cm-content')).toContainText('Wireless Headphones')
  await dialog.screenshot({ path: 'test-results/runner-small.png' })
  await inspector.getByRole('button', { name: 'Request', exact: true }).click()
  await expect(inspector).toContainText('Request details weren’t kept')
  await dialog.locator('.runItem').last().click()
  await expect(inspector.locator('.cm-content')).toContainText('Travel Pouch')
  await inspector.getByRole('button', { name: 'Response', exact: true }).click()
  await expect(inspector).toContainText('Response details weren’t kept')
  await expect(inspector).toContainText('201')
  await dialog.getByRole('button', { name: 'Configure run' }).click()
  await expect(check(page, 'Keep request details for Create product')).toBeChecked()
  await choose(dialog.getByLabel('Request details', { exact: true }), 'None')
  await choose(dialog.getByLabel('Response details', { exact: true }), 'Failures and errors')
  await run(page).click()
  await expect(dialog.getByText('Run complete')).toBeVisible()
  await expect(inspector).toContainText('Response details weren’t kept')
  await inspector.getByRole('button', { name: 'Tests', exact: true }).click()
  await expect(inspector.getByText('PASS', { exact: true })).toHaveCount(2)
})

test('failures-only details survive reruns and the run log links back to the failed request', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Scripts', exact: true }).click()
  await page.getByRole('button', { name: 'Post-response' }).click()
  await page.locator('.scripts .cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(
    'console.log("checking products"); pm.test("unexpected count", () => pm.expect(1).to.equal(2));',
  )
  await openRunner(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  await check(page, 'Select all requests').uncheck()
  await check(page, 'GET Get all products').check()
  await choose(dialog.getByLabel('Request details', { exact: true }), 'None')
  await choose(dialog.getByLabel('Response details', { exact: true }), 'Failures and errors')
  for (const button of [run(page), dialog.getByRole('button', { name: 'Rerun' })]) {
    await button.click()
    await expect(dialog.getByText('Run complete')).toBeVisible()
    await dialog.getByRole('button', { name: /Failed 1/ }).click()
    await expect(dialog.locator('.assertions')).toContainText('unexpected count')
    await dialog.getByRole('button', { name: 'Console log' }).click()
    await expect(dialog.locator('pre')).toContainText('checking products')
    await dialog.locator('.runItem').click()
    await expect(dialog.locator('.cm-content')).toContainText('Wireless Headphones')
    await dialog.getByRole('button', { name: 'Request', exact: true }).click()
    await expect(dialog.locator('.runInspector')).toContainText('Request details weren’t kept')
  }
})

test('collection selection controls the folder list and resets the scope', async ({ page }) => {
  await page.goto('/')
  await newConfiguration(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  const collection = dialog.getByRole('combobox', { name: 'Collection', exact: true })
  const folder = dialog.getByRole('combobox', { name: 'Folder', exact: true })
  await expect(collection).toHaveText('Select a collection')
  await expect(folder).toBeDisabled()
  await expect(dialog.locator('.runRow')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Run collection' })).toBeDisabled()
  await dialog.screenshot({ path: 'test-results/runner-empty.png' })
  await collection.click()
  await expect(page.getByRole('option', { name: 'Products', exact: true })).toHaveCount(0)
  await page.getByRole('option', { name: 'Storefront API', exact: true }).click()
  await expect(folder).toHaveText('Entire collection')
  await folder.click()
  await expect(page.getByRole('option')).toHaveText([
    'Entire collection',
    'Products',
    'Orders',
    'Customers',
  ])
  await page.getByRole('option', { name: 'Orders', exact: true }).click()
  await expect(dialog.locator('.runRow label span')).toHaveText([
    'Get all orders',
    'Get order by ID',
    'Create order',
  ])
  await choose(folder, 'Entire collection')
  await expect(dialog.locator('.runRow label span')).toHaveCount(10)
  await choose(folder, 'Customers')
  await choose(collection, 'Authentication')
  await expect(folder).toBeDisabled()
  await expect(folder).toHaveText('No folders')
  await expect(dialog.locator('.runRow label span')).toHaveText(['Log in', 'Get profile'])
  await expect(dialog.getByRole('button', { name: 'Run Authentication' })).toBeEnabled()
  await choose(collection, 'Storefront API')
  await expect(folder).toHaveText('Entire collection')
  await expect(dialog.locator('.runRow label span')).toHaveCount(10)
})

test('Run from a folder preselects both fields and runs only that folder', async ({ page }) => {
  await page.goto('/')
  await page.locator('.tree').getByText('Orders', { exact: true }).click({ button: 'right' })
  await page.locator('.treeMenu').getByRole('button', { name: 'Run', exact: true }).click()
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  const collection = dialog.getByRole('combobox', { name: 'Collection', exact: true })
  const folder = dialog.getByRole('combobox', { name: 'Folder', exact: true })
  await expect(collection).toHaveText('Storefront API')
  await expect(folder).toHaveText('Orders')
  await dialog.getByRole('button', { name: 'Run Orders' }).click()
  await expect(dialog.getByText('Run complete')).toBeVisible()
  await expect(dialog.locator('.runItem')).toHaveCount(3)
  await dialog.getByRole('button', { name: 'Configure run' }).click()
  await expect(collection).toHaveText('Storefront API')
  await expect(folder).toHaveText('Orders')
})
