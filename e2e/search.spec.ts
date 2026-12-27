import { visibleBox } from './bounds'
import type { Page } from '@playwright/test'
import { newConfiguration } from './runner'
import { test, expect } from './test'
import { choose } from './dropdown'

function search(page: Page) {
  const panel = page.locator('#popup-search')
  const input = page.locator('header').getByRole('combobox', { name: 'Search Postie' })
  const button = (name: string) => panel.getByRole('button', { name, exact: true })
  const options = panel.getByRole('option')
  async function open(text = '') {
    await page.locator('header .search').click()
    await expect(input).toBeFocused()
    if (text) await input.fill(text)
  }
  async function jump(text: string) {
    await open(text)
    await expect(options.first()).toBeVisible()
    await input.press('Enter')
    await expect(panel).toHaveCount(0)
  }
  return { panel, input, options, button, open, jump }
}

test('combine sources and filters, browse more matches and jump to the relevant editor pane', async ({
  page,
}) => {
  await page.goto('/')
  const { open, input, button, options, panel, jump } = search(page)
  await open()
  await button('Show more requests').click()
  await expect(options.nth(6)).toBeVisible()
  await button('Folders').click()
  await input.fill('orders')
  await expect(panel.getByRole('group', { name: 'Folders', exact: true })).toBeVisible()
  await expect(panel.getByRole('group', { name: 'Requests', exact: true })).toBeVisible()
  await button('Requests').click()
  await expect(options).toHaveCount(1)
  await button('Clear filters (1)').click()
  await button('Console').click()
  await input.fill('definitely_no_such_term')
  await button('Clear source filters').click()
  await button('Search tips').click()
  await button('method:get "products"').click()
  await expect(input).toBeFocused()
  await expect(options.first()).toContainText('Get all products')
  await expect(options.first().locator('mark').first()).toHaveText('products')
  await button('All sources').click()
  await input.fill('"Travel Pouch" method:post in:requests')
  await options.first().click()
  await expect(page.locator('.filetab.current')).toContainText('Create product')
  await expect(page.locator('.request-content')).toContainText('Travel Pouch')
  await jump('in:requests method:get "Get all products" "application/json"')
  await expect(page.locator('[data-tour-tab="Headers"]')).toHaveClass(/active/)
  await jump('in:requests collections/storefront-api/products/get-all-products.request.yaml')
  await expect(page.locator('.filetab.current')).toContainText('Get all products')
  await jump('in:variables baseUrl')
  await expect(page.locator('.filetab.current')).toContainText('Development')
  await jump('in:settings autocomplete')
  await expect(page.locator('#popup-settings')).toBeVisible()
})

test('search logs, drafts, scripts and response data without repeating the request', async ({
  page,
}) => {
  let sends = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/run')) sends++
  })
  await page.goto('/')
  const { jump } = search(page)
  await jump('in:scripts "pm.response.to.have.status"')
  const code = page.locator('.scripts .cm-content')
  await expect(code).toContainText('pm.test')
  await code.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(
    'console.log("checkout trace"); pm.test("fresh assertion",()=>pm.expect(true).to.be.true)',
  )
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response')).toContainText('1/1')
  await jump('in:console status:2xx "checkout trace"')
  await expect(page.locator('#console-logs pre').first()).toContainText('checkout trace')
  await page.getByLabel('Close console').click()
  await jump('in:history status:200 method:GET')
  await expect(page.locator('aside .history').first()).toBeVisible()
  await jump('in:responses "fresh assertion"')
  await expect(page.locator('.response')).toContainText('fresh assertion')
  await jump('in:responses "Wireless Headphones"')
  await expect(page.locator('.response')).toContainText('Wireless Headphones')
  await page.getByLabel('Request URL').fill('{{baseUrl}}/private-draft-path')
  await jump('in:tabs is:open "Get all orders"')
  await jump('in:drafts is:unsaved private-draft-path')
  await expect(page.getByLabel('Request URL')).toHaveValue('{{baseUrl}}/private-draft-path')
  expect(sends).toBe(1)
})

test('workspaces are opt-in, include retained drafts, and open the right workspace', async ({
  page,
}) => {
  await page.goto('/')
  const { open, input, button, options } = search(page)
  await page.getByLabel('Request URL').fill('{{baseUrl}}/unique-session-url')
  await page.locator('header .workspace').click()
  const picker = page.locator('#popup-workspace')
  await picker.getByRole('button', { name: 'New workspace' }).click()
  await picker.getByLabel('Workspace name').fill('Search sandbox')
  await picker.getByRole('button', { name: 'Create workspace' }).click()
  await expect(page.locator('header .workspace')).toHaveText('Search sandbox')
  await page.keyboard.press('ControlOrMeta+n')
  await page.getByLabel('Request URL').fill('{{postieOrigin}}/demo/orders')
  const { promise: pending, resolve: finish } = Promise.withResolvers<void>()
  await page.route('**/api/run', async (route) => {
    await pending
    await route.abort()
  })
  const started = page.waitForRequest('**/api/run')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await started
  await open('in:drafts unique-session-url')
  await expect(page.getByText('No results found.')).toBeVisible()
  await button('All workspaces').click()
  await expect(options.first()).toContainText('Local Workspace')
  await input.press('Enter')
  await expect(page.getByText(/Wait for the current operation/)).toBeVisible()
  finish()
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
  await input.fill('in:drafts workspace:"Local Workspace" unique-session-url')
  await input.press('Enter')
  await expect(page.locator('header .workspace')).toHaveText('Local Workspace')
  await expect(page.getByLabel('Request URL')).toHaveValue('{{baseUrl}}/unique-session-url')
})

test('runner search opens the saved configuration or the chosen historical record', async ({ page }) => {
  await page.goto('/')
  const { jump } = search(page)
  const modal = page.getByRole('region', { name: 'Collection Runner' })
  const click = (name: string) => modal.getByRole('button', { name, exact: true }).click()
  await newConfiguration(page)
  await choose(modal.getByLabel('Collection', { exact: true }), 'Storefront API')
  await modal.getByLabel('Select all requests').uncheck()
  await modal.getByLabel('GET Get all products').check()
  await click('Save configuration')
  await modal.getByLabel('Configuration name').fill('Search timing sample')
  await click('Save')
  await expect(modal.getByLabel('Saved configurations')).toHaveText('Search timing sample')
  await modal.getByLabel('Record history').check()
  for (const action of ['Run Storefront API', 'Rerun']) {
    await click(action)
    await expect(modal.getByText('Recorded', { exact: true })).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await jump('in:runners search-timing-sample.run.yaml')
  await expect(modal.getByLabel('Saved configurations')).toHaveText('Search timing sample')
  await page.keyboard.press('Escape')
  await jump('in:run-history "search timing sample" #1')
  await expect(modal.locator('tbody tr')).toHaveCount(2)
  await expect(modal.locator('tbody tr').last()).toHaveAttribute('aria-selected', 'true')
})

test('a missing source warns without hiding matches, large groups paginate on demand', async ({
  page,
}) => {
  await page.route('**/api/runner', (route) => route.abort())
  let attempt = 0
  await page.route('**/api/workspaces', (route) =>
    attempt++
      ? route.abort()
      : route.fulfill({ json: [{ id: 'missing', name: 'Removed workspace' }, { error: 'Invalid' }] }),
  )
  await page.route('**/api/load', async (route) => {
    if (route.request().postDataJSON().workspaceId === 'missing') return route.abort()
    const data = await (
      await route.fetch({
        headers: {
          ...route.request().headers(),
          origin: new URL(route.request().url()).origin,
          'sec-fetch-site': 'same-origin',
        },
      })
    ).json()
    data.collections[0].description = { content: 'test documentation' }
    data.collections[0].item[0].item[0].captures = [
      { source: { kind: 'json', path: ['id'] }, scope: 'collection', key: 'capturedItem' },
    ]
    data.environments.push({
      id: 'many',
      name: 'Sample',
      values: Array.from({ length: 70 }, (_, i) => ({ key: 'alpha' + i, value: 'test' })),
    })
    await route.fulfill({ json: data })
  })
  await page.goto('/')
  const { open, button, panel, options } = search(page)
  await open('in:scripts capturedItem')
  await expect(options.first()).toContainText('Capture')
  await page.getByRole('combobox', { name: 'Search Postie' }).fill('alpha')
  await button('Variables').click()
  await expect(options).toHaveCount(60)
  await button('Show more variables').click()
  await expect(options).toHaveCount(70)
  await button('All workspaces').click()
  await expect(panel.getByRole('alert')).toContainText('Removed workspace')
  await button('All workspaces').click()
  await button('All workspaces').click()
  await expect(panel.getByRole('alert')).toContainText('Other workspaces')
  await expect(panel.getByRole('alert')).toContainText('runs')
  await expect(options.first()).toContainText('alpha')
})

test('errors before an HTTP response remain searchable and open the test results', async ({ page }) => {
  const result = {
    id: 'list-products',
    name: 'Offline example',
    method: 'GET',
    error: 'Unable to resolve host',
    tests: [],
    headers: [],
    logs: [],
    body: '',
  }
  await page.route('**/api/run', (route) =>
    route.fulfill({
      body:
        JSON.stringify({ result }) +
        '\n' +
        JSON.stringify({
          done: { values: [{ key: 'baseUrl', value: '{{postieOrigin}}/demo' }], variables: [] },
        }) +
        '\n',
    }),
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible()
  await search(page).jump('in:responses status:error "resolve host"')
  await expect(page.locator('.response .assertions')).toContainText('Unable to resolve host')
})

test('the same header field handles typing, navigation, filters, clearing and dismissing', async ({
  page,
}) => {
  await page.goto('/')
  const { input, button, options, panel } = search(page)
  const header = page.locator('header')
  const original = await input.elementHandle()
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await expect(panel).toHaveCount(0)
  await input.click()
  await page.keyboard.type('Get all')
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-controls', 'postie-results')
  await expect(panel.locator('input')).toHaveCount(0)
  await input.press('ArrowDown')
  await expect(input).toBeFocused()
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
  await button('Requests').click()
  await input.press('ControlOrMeta+k')
  await page.keyboard.type('orders')
  await expect(input).toHaveValue('orders')
  await input.click()
  await expect(input).toHaveValue('orders')
  await header.getByRole('button', { name: 'Clear search' }).click()
  await expect(input).toHaveValue('')
  await expect(input).toBeFocused()
  await expect(button('Requests')).toHaveAttribute('aria-pressed', 'true')
  await header.getByRole('button', { name: 'Close search' }).click()
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await input.focus()
  await expect(button('All sources')).toHaveAttribute('aria-pressed', 'true')
  await input.fill('orders')
  await header.locator('.brand').click()
  await expect(input).toHaveValue('')
  await expect(panel).toHaveCount(0)
  expect(await original.evaluate((el) => el.isConnected)).toBe(true)
})

test('responsive header keeps the field clear of other controls and opens in place on phones', async ({
  page,
}) => {
  await page.goto('/')
  const { input, panel } = search(page)
  await page.evaluate(() => document.fonts.ready)
  for (const width of [1440, 1302, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 700 })
    expect((await visibleBox(input)).width).toBeGreaterThan(70)
    await input.click()
    await expect(input).toBeFocused()
    await expect(panel).toBeInViewport({ ratio: 1 })
    const bar = await visibleBox(input)
    if (width > 760) {
      const left = await visibleBox(page.locator('header .soft').last())
      const right = await visibleBox(page.locator('header .tourTrigger'))
      expect(bar.x).toBeGreaterThan(left.x + left.width)
      expect(bar.x + bar.width).toBeLessThan(right.x)
    } else {
      expect(bar.width).toBeGreaterThan(width - 24)
      await page.keyboard.type('method:GET')
      await expect(input).toHaveValue('method:GET')
    }
    await input.press('Escape')
    await expect(panel).toHaveCount(0)
  }
})
