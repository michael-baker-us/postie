import { visibleBox } from './bounds'
import type { Locator, Page } from '@playwright/test'
import { newConfiguration } from './runner'
import { test, expect } from './test'
import { choose } from './dropdown'

const btn = (p: Page | Locator, name: string) => p.getByRole('button', { name, exact: true })
const start = (p: Page) => btn(p, 'Run Storefront API').click()
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await newConfiguration(page)
  await choose(page.getByRole('combobox', { name: 'Collection', exact: true }), 'Storefront API')
})
test('a folder can be dropped after the last group, including a no-op drop on the final folder', async ({
  page: p,
}) => {
  const groups = p.locator('.runFolder button')
  await groups.first().click()
  await groups.first().click()
  for (const group of await groups.all()) await group.click()
  const list = p.locator('.sequence .scroll')
  const box = await visibleBox(list)
  const drop = async (group: Locator) =>
    group.dragTo(list, { targetPosition: { x: 42, y: box.height - 20 } })
  await drop(groups.last())
  await expect(groups).toHaveText(['Products', 'Orders', 'Customers'])
  await drop(groups.first())
  await expect(groups).toHaveText(['Orders', 'Customers', 'Products'])
  await btn(p, 'Reset order').click()
  await expect(groups).toHaveText(['Products', 'Orders', 'Customers'])
})
test('stop cancels an in-flight run and rerun displays transport errors', async ({ page: p }) => {
  const file = p.waitForEvent('filechooser')
  await btn(p, 'Choose data file').click()
  await (
    await file
  ).setFiles({ name: 'rows.json', mimeType: 'application/json', buffer: Buffer.from('[{"value":2}]') })
  await p.getByLabel('Stop on error or test failure').check()
  const { promise: gate, resolve: release } = Promise.withResolvers<void>()
  await p.route('**/api/run', async (r) => {
    if (r.request().postDataJSON().stop) await gate
    await r.fulfill({ body: '{"error":"Run interrupted"}\n' })
  })
  await start(p)
  await btn(p, 'Stop').click()
  release()
  await expect(p.locator('.runStatus')).toContainText('Stopped')
  await btn(p, 'Rerun').click()
  await expect(p.locator('.runStatus')).toContainText('Run interrupted')
})
test('run summary distinguishes absent, oversized, skipped, errored and plain text results', async ({
  page: p,
}) => {
  const results = [
    { name: 'Limit', bodyOmitted: true, requestDetails: { headers: [], body: null } },
    { name: 'Empty', body: '', requestDetails: { headers: [], body: '' } },
    { name: 'Text', body: 'ready', tests: [{ name: 'unused', skipped: true }] },
    { name: 'Skipped request', skipped: true, code: 0, url: '' },
    { name: 'Error request', code: 0, error: 'Connection failed', url: '' },
    { name: 'No response', code: 0, url: '' },
  ].map((r, i) => ({
    result: {
      id: 'row-' + i,
      iteration: 1,
      method: 'GET',
      code: 200,
      url: 'http://localhost',
      logs: [],
      headers: [],
      tests: [],
      body: '',
      ...r,
    },
  }))
  await p.route('**/api/run', (r) => {
    const { collection, environment } = r.request().postDataJSON()
    const done = { values: environment.values, variables: collection.variable || [] }
    return r.fulfill({ body: [...results, { done }].map((x) => JSON.stringify(x) + '\n').join('') })
  })
  await start(p)
  const inspector = p.locator('.runInspector')
  const show = (name: string) => p.locator('.runItem').filter({ hasText: name }).click()
  await expect(inspector).toContainText('300 KB')
  await btn(inspector, 'Request').click()
  await inspector.getByRole('button', { name: /Request headers/ }).click()
  await expect(inspector).toContainText('No headers')
  await btn(inspector, 'Body').click()
  await expect(inspector).toContainText('300 KB')
  await show('Empty')
  await expect(inspector).toContainText('No request body')
  await btn(inspector, 'Response').click()
  await expect(inspector).toContainText('No response body')
  await show('Text')
  await expect(inspector).toContainText('ready')
  await show('Skipped request')
  await expect(inspector).toContainText('This request was skipped')
  await show('Error request')
  await expect(inspector).toContainText('Connection failed')
  await show('No response')
  await expect(inspector).toContainText('No response received')
  await btn(inspector, 'Request').click()
  await expect(inspector).toContainText('No request was sent')
  await p
    .locator('.runFilters')
    .getByRole('button', { name: /Console log/ })
    .click()
  await expect(p.getByText('No console messages.')).toBeVisible()
})
