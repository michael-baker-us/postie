import { test, expect } from './test'
import { choose } from './dropdown'

async function open(page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Runner', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const button = (name) => dialog.getByRole('button', { name, exact: true })
  const field = (name) => dialog.getByLabel(name, { exact: true })
  const select = (label, name) => choose(field(label), name)
  const save = async (name, action = 'Save configuration') => {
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
  await select('Trend metric', 'Run duration')
  await select('History request', 'Get all products')
  await select('Trend metric', 'P95 response')
  await dialog.locator('.trendPlot button').last().click()
  await expect(dialog.locator('tbody tr').last()).toHaveAttribute('aria-selected', 'true')
  await dialog.locator('tbody tr button').first().click()
  await select('Trend metric', 'Failure rate')
  await expect(dialog.locator('.trendHeader strong')).toHaveText('0%')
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
  let resolve
  const pending = new Promise((done) => (resolve = done))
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
    const store = ws.collections.find((c) => c.id === 'store')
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
  async function run(action) {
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
    const [products, orders] = ws.collections.find((c) => c.id === 'store').item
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
  await expect(dialog).not.toContainText('private-example')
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
