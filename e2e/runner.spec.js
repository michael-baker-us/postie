import { expect, test } from '@playwright/test'
import { choose } from './dropdown'

const row = (page, id) => page.locator(`.runRow[data-tree-id="${id}"]`)
const runner = (page) => page.getByText('Runner', { exact: true })
const run = (page) => page.getByRole('button', { name: 'Run Storefront API' })
const check = (page, name) => page.getByRole('dialog').getByRole('checkbox', { name, exact: true })

test('run order follows dragged folders and requests through rerun and configure without saving', async ({
  page,
  baseURL,
}) => {
  const loaded = page.waitForResponse('**/api/load')
  await page.goto('/')
  const initial = await (await loaded).json()
  await runner(page).click()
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
  await page.getByRole('dialog').screenshot({ path: 'test-results/runner.png' })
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
  await runner(page).click()
  await expect(folders).toHaveText(['Products', 'Orders', 'Customers'])
  await expect(check(page, 'Include Orders')).toBeChecked()
  const headers = { origin: baseURL, 'sec-fetch-site': 'same-origin', 'x-postie': 'local' }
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
    const store = ws.collections.find((c) => c.id === 'store')
    const [products, orders, customers] = store.item
    store.item = [products, orders]
    products.item = [customers]
    customers.item = customers.item.slice(0, 1)
    orders.item = orders.item.slice(0, 1)
    const event = (listen, code) => [{ listen, script: { type: 'text/javascript', exec: [code] } }]
    products.event = event('prerequest', 'pm.variables.set("fromProducts", true)')
    customers.item[0].event = event(
      'test',
      'pm.test("original folder scope",()=>pm.expect(pm.variables.get("fromProducts")).to.eql(true))',
    )
    await route.fulfill({ json: ws })
  })
  await page.goto('/')
  await runner(page).click()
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
  await runner(page).click()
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
  await choose(page.getByLabel('Collection or folder'), 'Storefront API / Products')
  await expect(first.locator('.runCount')).toHaveText('1')
  await expect(page.locator('.runFolder')).toHaveCount(0)
  await check(page, 'Select all requests').uncheck()
  await expect(page.getByRole('button', { name: 'Run Products' })).toBeDisabled()
})
