import type { Page } from '@playwright/test'
import { newConfiguration } from './runner'
import { test, expect } from './test'
import { choose } from './dropdown'

async function open(page: Page) {
  await page.goto('/')
  await newConfiguration(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  const field = (name: string) => dialog.getByLabel(name, { exact: true })
  const select = (label: string, name: string) => choose(field(label), name)
  const save = async (name: string, action = 'Save configuration') => {
    await button(action).click()
    await field('Configuration name').fill(name)
    await button('Save').click()
    await expect(field('Saved configurations')).toHaveText(name)
  }
  return { dialog, button, field, select, save }
}

test('saved folder order and history survive reopen and rerun without recording unselected runs', async ({
  page,
}) => {
  const { dialog, button, field, select, save } = await open(page)
  await select('Collection', 'Storefront API')
  await select('Folder', 'Products')
  await field('Iterations').fill('2')
  await field('Delay (ms)').fill('5')
  await field('Stop on error or test failure').check()
  await field('Select all requests').uncheck()
  await field('GET Get all products').check()
  await field('GET Get product by ID').check()
  await field('GET Get product by ID').press('Alt+ArrowUp')
  await select('Response details', 'Failures and errors')
  await save('Product timings')
  const record = field('Record history')
  await expect(record).not.toBeChecked()
  await button('Run Products').click()
  await expect(dialog.getByText('Run complete')).toBeVisible()
  await button('Run history').click()
  await expect(dialog).toContainText('No runs recorded')
  await button('Back').click()
  await button('Configure run').click()
  await record.check()
  await open(page)
  await select('Saved configurations', 'Product timings')
  await expect(record).toBeChecked()
  await expect(field('Folder')).toHaveText('Products')
  await expect(field('Response details')).toHaveText('Failures and errors')
  await expect(field('Iterations')).toHaveValue('2')
  await expect(field('Delay (ms)')).toHaveValue('5')
  await expect(field('Stop on error or test failure')).toBeChecked()
  await expect(field('POST Create product')).not.toBeChecked()
  await expect(dialog.locator('.runRow label span').first()).toHaveText('Get product by ID')
  await dialog.screenshot({ path: 'test-results/saved-config.png' })
  for (const action of ['Run Products', 'Rerun']) {
    await button(action).click()
    await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
    await expect(dialog.locator('.runItem')).toHaveCount(4)
    await expect(dialog.locator('.runItem').first()).toContainText('Get product by ID')
  }
  await button('Run history').click()
  await expect(dialog.locator('tbody tr')).toHaveCount(2)
  await expect(dialog.locator('tbody tr').first()).toContainText('Complete')
  await dialog.screenshot({ path: 'test-results/run-history.png' })
  await button('Run duration').click()
  await select('History request', 'Get all products')
  await button('P95 response').click()
  await dialog.locator('.trendPlot button').last().click()
  await expect(dialog.locator('tbody tr').last()).toHaveAttribute('aria-selected', 'true')
  await dialog.locator('tbody tr button').first().click()
  await button('Failure rate').click()
  await expect(button('Failure rate').locator('strong')).toHaveText('0%')
  await button('Back').click()
  await button('Configure run').click()
  await field('Iterations').fill('3')
  await expect(button('Run Products')).toBeDisabled()
  await save('More products', 'Save changes')
  await record.uncheck()
  await open(page)
  await select('Saved configurations', 'More products')
  await expect(record).not.toBeChecked()
  await button('Run history').click()
  await expect(dialog.locator('tbody tr')).toHaveCount(2)
  await button('Clear history').click()
  await button('Cancel').click()
  await button('Clear history').click()
  await button('Clear all').click()
  await expect(dialog).toContainText('No runs recorded')
  await button('Back').click()
  await button('Delete configuration').click()
  await button('Delete').click()
  await expect(field('Saved configurations')).toHaveText('New configuration')
})

test('a data-driven configuration requires its local file again and can be copied or removed', async ({
  page,
}) => {
  const { dialog, button, field, select, save } = await open(page)
  await select('Collection', 'Storefront API')
  const upload = () =>
    dialog.locator('input[type=file]').setInputFiles({
      name: 'cases.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('name\nprivate-example\nother-case'),
    })
  await upload()
  await expect(field('Iterations')).toHaveValue('2')
  await field('Iterations').fill('1')
  await save('CSV run')
  await open(page)
  await select('Saved configurations', 'CSV run')
  await expect(button('Run Storefront API')).toBeDisabled()
  await expect(dialog).toContainText('Reattach cases.csv')
  await upload()
  await expect(button('Run Storefront API')).toBeEnabled()
  await expect(field('Iterations')).toHaveValue('1')
  await button('Remove data file').click()
  await button('Save as new configuration').click()
  await field('Configuration name').fill('CSV run')
  await button('Save').click()
  await expect(dialog.getByRole('alert')).toContainText('different configuration name')
  await button('Cancel').click()
  await save('Without data', 'Save as new configuration')
  await field('Record history').check()
  await button('Delete configuration').click()
  await button('Delete').click()
  await select('Saved configurations', 'CSV run')
  await select('Saved configurations', 'New configuration')
  await expect(field('Collection')).toHaveText('Select a collection')
})

test('a stopped or failed run keeps its status and a history write error leaves results available', async ({
  page,
}) => {
  const { dialog, button, field, select, save } = await open(page)
  await select('Collection', 'Authentication')
  await save('Error outcomes')
  await field('Record history').check()
  const { promise: pending, resolve: resolve } = Promise.withResolvers<void>()
  await page.route('**/api/run', async (route) => {
    await pending
    await route.fulfill({ body: '{"error":"Transport failure"}\n' })
  })
  await button('Run Authentication').click()
  await button('Stop').click()
  await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
  resolve()
  await button('Rerun').click()
  await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
  await button('Run history').click()
  await expect(dialog.locator('tbody tr')).toContainText(['Error', 'Stopped'])
  await expect(dialog).toContainText('No measurements')
  await button('Back').click()
  await page.route('**/api/runner', (r) =>
    r.fulfill({ status: 400, json: { error: 'History unavailable' } }),
  )
  await button('Rerun').click()
  await expect(dialog).toContainText('History not saved')
  await button('Run history').click()
  await expect(dialog.getByRole('alert')).toContainText('History unavailable')
  await button('Back').click()
  await expect(dialog).toContainText('Transport failure')
  await open(page)
  await expect(dialog).toContainText('Could not load configurations')
})

test('removed endpoints are skipped and new requests stay excluded when loading a saved selection', async ({
  page,
}) => {
  const { dialog, button, field, select, save } = await open(page)
  await select('Collection', 'Storefront API')
  await save('Original endpoints')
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
    const first = store.item.shift()
    store.item.push({
      id: 'extra',
      name: 'Extra',
      item: [{ ...first.item[0], id: 'new-endpoint', name: 'Unreviewed' }],
    })
    await route.fulfill({ json: ws })
  })
  await open(page)
  await select('Saved configurations', 'Original endpoints')
  await expect(field('GET Unreviewed')).not.toBeChecked()
  await expect(dialog).toContainText('Review the selected requests')
  await field('Record history').check()
  await expect(button('Run Storefront API')).toBeDisabled()
})

test('compare any two recorded collections, including changes outside the selected folder', async ({
  page,
}) => {
  const { dialog, button, field, select, save } = await open(page)
  await select('Collection', 'Storefront API')
  await select('Folder', 'Products')
  await field('Select all requests').uncheck()
  await field('GET Get all products').check()
  await save('Compare product builds')
  await field('Record history').check()
  async function run(action: string) {
    await button(action).click()
    await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
  }
  await run('Run Products')
  await run('Rerun')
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
    const [products, orders] = ws.collections.find((c: { id: string }) => c.id === 'store').item
    const first = products.item[0]
    first.name = 'Browse products'
    first.request.header.push({ key: 'X-Version', value: 'private-example' })
    first.event[0].script.exec.push('// check updated response')
    orders.item.pop()
    orders.item.push({ ...orders.item[0], id: 'new-id', name: 'Pending orders' })
    await route.fulfill({ json: ws })
  })
  await open(page)
  await select('Saved configurations', 'Compare product builds')
  await run('Run Products')
  await button('Run history').click()
  await expect(dialog.locator('.versionCell')).toHaveText(['Changed', 'Unchanged', 'Baseline'])
  await button('Changed').click()
  await expect(dialog.locator('.diffSummary')).toContainText('1 added1 modified1 removed')
  await expect(dialog.locator('.diffOld').first()).toContainText('Get all products')
  await expect(dialog.locator('.diffNew').first()).toContainText('Browse products')
  await expect(dialog).toContainText('Post-response script')
  await expect(dialog).toContainText('Headers')
  await expect(dialog).toContainText('Not sent in either run')
  await expect(dialog.locator('.diffItem').first()).toContainText(/Avg. response.*ms → .*ms/)
  await expect(dialog.locator('.cm-mergeView .cm-editor')).toHaveCount(2)
  await expect(dialog.locator('.diffNote')).toContainText('Showing recorded fields')
  await expect(dialog).not.toContainText('private-example')
  await button('Unified').click()
  await expect(dialog.locator('.diffEditor .cm-editor')).toHaveCount(1)
  await expect(dialog.locator('.cm-deletedChunk').first()).toBeVisible()
  await expect(dialog.locator('.cm-chunkButtons')).toHaveCount(0)
  await button('Next changed item').click()
  await expect(dialog.locator('.diffNew')).toContainText('Pending orders')
  await button('Previous changed item').click()
  await button('Side by side').click()
  await expect(dialog.locator('.cm-mergeView .cm-editor')).toHaveCount(2)
  await dialog.screenshot({ path: 'test-results/collection-changes.png' })
  await field('Compare from').click()
  await page.getByRole('option', { name: /^#1 / }).click()
  await field('Compare to').click()
  await page.getByRole('option', { name: /^#2 / }).click()
  await expect(dialog).toContainText('No collection changes')
  await button('Run history').click()
  await button('Compare runs').click()
  await expect(dialog).toContainText('Browse products')
})

test('history charts link spikes, collection changes and missing timings to recorded runs', async ({
  page,
}) => {
  const { dialog, button, select, save } = await open(page)
  await select('Collection', 'Storefront API')
  await select('Folder', 'Products')
  await save('Chart inspection')
  const runs = Array.from({ length: 100 }, (_, i) => {
    const total = {
      average: 31 + i,
      p95: 54 + i,
      failures: i === 1 ? 1 : 0,
      failureRate: i === 1 ? 2.5 : 0,
      count: 40,
      passed: 39,
      tests: 40,
    }
    return {
      start: Date.now() - i * 60000,
      duration: 5500 + i * 20,
      state: i === 1 ? 'Failed' : 'Complete',
      iterations: 10,
      total,
      version: i > 1 ? 'old' : 'new',
      tree: [],
      requests: i === 1 ? {} : { 'list-products': total },
    }
  })
  let history = runs.slice(0, 1)
  await page.route('**/api/runner', (r) => r.fulfill({ json: history }))
  await button('Run history').click()
  await expect(dialog.locator('.trendLegend')).toContainText('First run recorded')
  await expect(dialog.locator('.trendMedian')).toHaveCount(0)
  await button('Back').click()
  history = runs
  await button('Run history').click()
  const plot = dialog.locator('.trendPlot')
  const points = plot.getByRole('button')
  await expect(points).toHaveCount(100)
  await expect(dialog.locator('.trendLegend')).toContainText('Median 80.5 ms')
  await page.setViewportSize({ width: 390, height: 720 })
  await points.first().hover()
  await expect(plot.getByRole('tooltip')).toContainText('Run #100')
  await page.setViewportSize({ width: 1440, height: 900 })
  await points.nth(1).hover()
  const tip = plot.getByRole('tooltip')
  await expect(tip).toContainText('Run #99')
  await expect(tip).toContainText('Failed requests1 / 40')
  await expect(tip).toContainText('Collection changed')
  await expect(points.first()).toHaveAttribute('aria-pressed', 'true')
  await points.nth(1).click()
  await expect(dialog.locator('.trendHeader')).toContainText('Run #99')
  await expect(button('Failure rate')).toContainText('2.5 pp')
  await points.nth(1).press('ArrowLeft')
  await expect(points.nth(2)).toBeFocused()
  await expect(dialog.locator('tr[aria-selected=true]')).toContainText('#98')
  await points.nth(2).press('ArrowRight')
  await expect(points.nth(1)).toBeFocused()
  await expect(tip).toHaveCount(0)
  await button('Failure rate').click()
  await expect(dialog.locator('tr[aria-selected=true] td').nth(7)).toHaveText('2.5%')
  await button('Avg. response').click()
  await points.last().click()
  await expect(dialog.locator('tbody tr').last()).toBeInViewport()
  await select('History range', 'Last 10 runs')
  await expect(points).toHaveCount(10)
  await expect(dialog.locator('tbody tr')).toHaveCount(10)
  await expect(dialog.locator('.trendHeader')).toContainText('Run #100')
  await expect(dialog.locator('.trendLegend')).toContainText('Median 35.5 ms')
  await select('History range', 'Last 25 runs')
  await expect(points).toHaveCount(25)
  await select('History request', 'Get all products')
  await expect(button('Run duration')).toHaveCount(0)
  await points.nth(1).click()
  await expect(button('Avg. response')).toContainText('No data')
  await expect(plot.locator('.trendPoint')).toHaveCount(24)
  await expect(plot.locator('.trendGuide .trendProblem')).toHaveCount(1)
  await button('Compare runs').click()
  await expect(dialog.getByLabel('Compare to')).toContainText('#99')
  await button('Run history').click()
  await expect(points.nth(1)).toHaveAttribute('aria-pressed', 'true')
})

test('compare unsaved request text between recordings in a read-only responsive diff', async ({
  page,
}) => {
  const { dialog, button, field, select, save } = await open(page)
  await select('Collection', 'Storefront API')
  await select('Folder', 'Products')
  await field('Select all requests').uncheck()
  await field('GET Get all products').check()
  await save('Session source example')
  await field('Record history').check()
  await button('Run Products').click()
  await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
  await page.locator('nav').getByRole('button', { name: 'Collections' }).click()
  await page.locator('.filetab').filter({ hasText: 'Get all products' }).click()
  await page.getByLabel('Request URL').fill('{{baseUrl}}/products?page=1&limit=2')
  await page.locator('nav').getByRole('button', { name: 'Runner', exact: true }).click()
  await button('Rerun').click()
  await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
  await button('Run history').click()
  await button('Changed').click()
  await expect(dialog.locator('.diffOld small')).toHaveText('Session')
  await expect(dialog.locator('.diffNew small')).toHaveText('Session')
  await expect(dialog.locator('.cm-merge-a')).toContainText('limit=10')
  await expect(dialog.locator('.cm-merge-b')).toContainText('limit=2')
  await expect(dialog.locator('.cm-content[contenteditable=true]')).toHaveCount(0)
  await expect(dialog.locator('.cm-changedLine').first()).toBeVisible()
  await dialog.screenshot({ path: 'test-results/collection-source-diff.png' })
  await page.setViewportSize({ width: 850, height: 750 })
  await expect(button('Unified')).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.locator('.cm-deletedChunk').first()).toContainText('limit=10')
  await button('Side by side').click()
  await expect(dialog.locator('.cm-mergeView .cm-editor')).toHaveCount(2)
})
