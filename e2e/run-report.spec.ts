import type { Locator, Page } from '@playwright/test'
import { newConfiguration } from './runner'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { test, expect } from './test'
import { choose } from './dropdown'

async function setup(page: Page) {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const field = (name: string) => page.getByLabel(name, { exact: true })
  await newConfiguration(page)
  await choose(field('Collection'), 'Storefront API')
  await choose(field('Folder'), 'Products')
  return { button, field, toggle: field('Download HTML report after run') }
}

async function simulate(page: Page, rows: object[]) {
  await page.route('**/api/run', (r) =>
    r.fulfill({
      body: [
        ...rows.map((result) => ({ result })),
        { done: { values: r.request().postDataJSON().environment.values, variables: [] } },
      ]
        .map((x) => JSON.stringify(x) + '\n')
        .join(''),
    }),
  )
}

async function download(page: Page, trigger: Locator) {
  const pending = page.waitForEvent('download', { timeout: 6000 })
  await trigger.click()
  return pending
}

test('opt in to standalone HTML reports, preview a real run, save the choice locally and opt out', async ({
  page,
}, testInfo) => {
  const { button, field, toggle } = await setup(page)
  await expect(toggle).not.toBeChecked()
  await field('Select all requests').uncheck()
  await field('GET Get all products').check()
  await field('POST Create product').check()
  await field('Iterations').fill('2')
  await toggle.check()
  await button('Save configuration').click()
  await field('Configuration name').fill('Product report')
  await page
    .getByRole('region', { name: 'Collection Runner' })
    .getByRole('button', { name: 'Save', exact: true })
    .click()
  await expect(field('Saved configurations')).toHaveText('Product report')
  await page.reload()
  await choose(field('Saved configurations'), 'Product report')
  await expect(toggle).toBeChecked()
  const report = await download(page, button('Run Products'))
  expect(report.suggestedFilename()).toMatch(/^postie-product-report-.*\.html$/)
  const file = testInfo.outputPath('report.html')
  await report.saveAs(file)
  await button('View report').click()
  const frame = page.frameLocator('iframe[title="HTML run report"]')
  await expect(frame.locator('h1')).toHaveText('Product report')
  await expect(frame.locator('#count')).toHaveText('4 of 4 results')
  await frame.getByLabel('Filter iteration').selectOption('2')
  await frame.getByLabel('Search results').fill('create product')
  await expect(frame.locator('#count')).toHaveText('1 of 4 results')
  await frame.getByText('Expand all').click()
  await expect(frame.locator('.entry:visible .exchange section').first()).toContainText('Travel Pouch')
  await expect(frame.locator('.entry:visible .exchange section').last()).toContainText('Travel Pouch')
  const copy = await download(page, button('Download HTML'))
  expect(await readFile(await copy.path(), 'utf8')).toBe(await readFile(file, 'utf8'))
  await button('Back to results').click()
  await button('Configure run').click()
  await toggle.uncheck()
  await page.reload()
  await choose(field('Saved configurations'), 'Product report')
  await expect(toggle).not.toBeChecked()
  const downloads: import('@playwright/test').Download[] = []
  page.on('download', (d) => downloads.push(d))
  await button('Run Products').click()
  await expect(page.getByText('Run complete')).toBeVisible()
  await expect(button('View report')).toHaveCount(0)
  expect(downloads).toHaveLength(0)
  // A file opened independently of the app must work without a network connection.
  const offline = await page.context().newPage()
  await offline.context().setOffline(true)
  await offline.goto(pathToFileURL(file).href)
  await expect(offline.locator('.iteration')).toHaveCount(2)
  await offline.locator('.entry > summary').first().click()
  await expect(offline.getByText('Status code is 200', { exact: false }).first()).toBeVisible()
  await offline.locator('.entry > summary').first().click()
  await offline.locator('.entry > summary').nth(1).click()
  await offline.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(offline.locator('details:not([open])')).toHaveCount(0)
  await offline.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(offline.locator('details[open]')).toHaveCount(1)
  await offline.screenshot({ path: 'test-results/html-report.png', fullPage: true })
  await offline.setViewportSize({ width: 390, height: 800 })
  expect(await offline.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  expect(
    await offline
      .locator('.time')
      .first()
      .evaluate((el) => el.clientHeight),
  ).toBeLessThan(30)
  await offline.close()
  await page.context().setOffline(false)
})

test('report filters attempts, escapes untrusted responses and masks common credentials', async ({
  page,
}) => {
  const { button, toggle } = await setup(page)
  const unsafe = '</pre><script>window.injected=true</script><img src="https://invalid.example/">'
  const rows = [
    {
      name: 'Rejected',
      code: 409,
      status: 'Conflict',
      tests: [{ name: 'Rejected order', passed: false, error: unsafe }],
      logs: ['order failed'],
      body: JSON.stringify({ message: unsafe, password: 'sensitive-password' }),
      requestDetails: {
        headers: [
          { key: 'Authorization', value: 'Bearer sensitive-auth' },
          { key: 'Accept', value: 'application/json' },
        ],
        body: 'password=sensitive-form&foo=bar',
      },
    },
    { name: 'Skipped', skipped: true, url: '', code: 0 },
    { name: 'Too large', requestDetails: { headers: [], body: null }, bodyOmitted: true },
    {
      name: 'Hidden',
      responseHidden: true,
      body: 'sensitive-hidden',
      tests: [{ name: 'later', skipped: true }],
    },
    { name: 'Network', error: 'Connection closed', code: 0, url: '' },
    {
      name: 'Plain',
      body: 'ready',
      requestDetails: {
        headers: [],
        body: JSON.stringify([{ key: 'password', value: 'sensitive-multipart' }]),
      },
    },
  ].map((row, i) => ({
    id: 'r' + i,
    iteration: 1,
    method: 'GET',
    code: 200,
    url: 'https://user:sensitive-user@sample.local/?a=1&api_key=sensitive-key',
    headers: [{ key: 'Set-Cookie', value: 'sensitive-cookie' }],
    body: '',
    logs: [],
    tests: [],
    ...row,
  }))
  await simulate(page, rows)
  await toggle.check()
  const report = await download(page, button('Run Products'))
  const html = await readFile(await report.path(), 'utf8')
  expect(html).not.toContain('sensitive-')
  expect(html).not.toContain(unsafe)
  expect(html).toContain('[redacted]')
  await button('View report').click()
  const frame = page.frameLocator('iframe')
  await frame.getByRole('button', { name: 'Failed 1' }).click()
  await expect(frame.locator('.entry:visible')).toHaveCount(1)
  await frame.getByText('Expand all').click()
  await expect(frame.locator('li .failure').first()).toHaveText(unsafe)
  await expect(frame.locator('img')).toHaveCount(0)
  await frame.getByText('Console (1)').click()
  await expect(frame.locator('.logs pre')).toHaveText('order failed')
  await frame.getByText('Collapse all').click()
  await frame.getByRole('button', { name: 'All 6' }).click()
  await frame.getByText('Expand all').click()
  await expect(frame.getByText('Response details not retained')).toBeVisible()
  await expect(frame.getByText(/Body omitted/)).toHaveCount(2)
  await frame.getByLabel('Search results').fill('does not exist')
  await expect(frame.locator('#empty')).toBeVisible()
})

test('report failures leave results available and stopped reruns still produce a report', async ({
  page,
}) => {
  const { button, toggle } = await setup(page)
  await toggle.check()
  await page.route('**/api/run', (r) => r.fulfill({ body: '{"error":"Execution interrupted"}\n' }))
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      HTMLAnchorElement.prototype.click = click
      throw Error('Download unavailable')
    }
  })
  await button('Run Products').click()
  await expect(page.getByRole('alert')).toContainText('Download unavailable')
  await button('View report').click()
  const frame = page.frameLocator('iframe')
  await expect(frame.locator('.failure')).toHaveText('Error: Execution interrupted')
  await button('Back to results').click()
  const { promise: gate, resolve: release } = Promise.withResolvers<void>()
  await page.route('**/api/run', async (r) => {
    await gate
    await r.abort()
  })
  await button('Rerun').click()
  const report = await download(page, button('Stop'))
  release()
  expect(await readFile(await report.path(), 'utf8')).toContain('>Stopped</b>')
})

test('report respects detail retention independently of local history', async ({ page }) => {
  const { button, field, toggle } = await setup(page)
  await choose(field('Folder'), 'Entire collection')
  await field('Select all requests').uncheck()
  await field('POST Create product').check()
  await choose(field('Request details'), 'None')
  await choose(field('Response details'), 'Failures and errors')
  await button('Save configuration').click()
  await field('Configuration name').fill('Restricted details')
  await page
    .getByRole('region', { name: 'Collection Runner' })
    .getByRole('button', { name: 'Save', exact: true })
    .click()
  await expect(field('Saved configurations')).toHaveText('Restricted details')
  await field('Record history').check()
  await toggle.check()
  const file = await download(page, button('Run Storefront API'))
  const html = await readFile(await file.path(), 'utf8')
  expect(html).toContain('<small>Products</small>')
  expect(html).toContain('Request details not retained')
  expect(html).toContain('Response details not retained')
  expect(html).not.toContain('Travel Pouch')
  await expect(page.getByText('Recorded', { exact: true })).toBeVisible()
  await button('Run history').click()
  await expect(page.locator('.historyTable tbody tr')).toHaveCount(1)
  await button('Back').click()
  await button('Configure run').click()
  await button('Delete configuration').click()
  await page
    .getByRole('region', { name: 'Collection Runner' })
    .getByRole('button', { name: 'Delete', exact: true })
    .click()
  await expect(toggle).not.toBeChecked()
})

test('jump to slow attempts and compare retained responses across iterations and retries', async ({
  page,
}) => {
  const { button, toggle, field } = await setup(page)
  await field('Iterations').fill('2')
  const unsafe = '<img src=x onerror=alert(1)>'
  const rows = [
    { body: JSON.stringify({ items: [{ price: 12 }], token: 'private-old' }) },
    { id: 'other', name: 'List', skipped: true, code: 0 },
    { iteration: 2, error: 'Timed out', code: 0, ms: 1550, body: '' },
    {
      iteration: 2,
      ms: 810,
      body: JSON.stringify({ items: [{ price: 14 }], token: 'private-new', note: unsafe }),
      tests: [{ name: 'Price unchanged', passed: false, error: 'Price increased' }],
    },
    { iteration: 2, ms: 0, body: 'not JSON' },
    { iteration: 2, responseHidden: true, body: 'private-hidden' },
  ].map((row) => ({
    id: 'item',
    iteration: 1,
    method: 'GET',
    name: 'Item',
    code: 200,
    url: 'https://test.local/',
    headers: [{ key: 'Via', value: 'edge-proxy' }],
    tests: [],
    logs: [],
    ms: 35,
    ...row,
  }))
  await simulate(page, rows)
  await toggle.check()
  const file = await download(page, button('Run Products'))
  expect(await readFile(await file.path(), 'utf8')).not.toContain('private-')
  await button('View report').click()
  const frame = page.frameLocator('iframe')
  await expect(frame.locator('.rate')).toContainText('3 of 5 passed · 1 skipped')
  expect(
    await frame
      .locator('.iteration h2')
      .first()
      .evaluate((h) => h.clientHeight),
  ).toBeLessThan(50)
  await frame.getByLabel('Filter iteration').selectOption('1')
  await frame.locator('.peaks button').click()
  await expect(frame.locator('.entry[open]')).toContainText('Timed out')
  await expect(frame.locator('#iteration')).toHaveValue('')
  await frame.getByText('Review all', { exact: false }).click()
  await expect(frame.locator('.entry[open]:visible')).toHaveCount(2)
  await frame.locator('#reset').click()
  await frame.getByLabel('Search results').fill('absent')
  await frame.locator('.issue').filter({ hasText: 'Price increased' }).click()
  const current = frame.locator('.entry').nth(3)
  await expect(current.locator('summary').first()).toBeFocused()
  await expect(current.locator('.target')).toContainText('Attempt 2')
  await current.getByText('Compare responses').click()
  const dialog = frame.getByRole('dialog')
  const reference = dialog.getByLabel('Reference attempt')
  await expect(reference).toHaveValue('#1 · Iteration 1 · Passed · 35 ms')
  await expect(dialog.locator('td')).toHaveText([
    '$["items"][0]["price"]',
    '12',
    '14',
    '$["note"]',
    'Missing',
    JSON.stringify(unsafe),
  ])
  await expect(dialog.locator('img')).toHaveCount(0)
  await expect(dialog.locator('.response .json-key').first()).toBeVisible()
  await reference.selectOption({ index: 2 })
  await expect(dialog).toContainText('Response bodies differ')
  await reference.selectOption({ index: 3 })
  await expect(dialog).toContainText('Response details not retained')
  await expect(dialog.locator('table')).toHaveCount(0)
  await dialog.getByText('Close').click()
  await current.getByText('Copy body').click()
  await expect(current.locator('.payload button')).toHaveText(/Copied|Selected/)
  await frame.getByLabel('Search results').fill('edge-proxy')
  await frame.locator('.entry > summary').first().click()
  await expect(frame.locator('.headers dd').first()).toBeVisible()
})
