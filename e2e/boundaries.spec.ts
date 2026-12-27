import { visibleBox } from './bounds'
import { newConfiguration } from './runner'
import { test, expect } from './test'
import { choose } from './dropdown'

test('an empty search keeps focus and keyboard navigation wraps after clearing it', async ({ page }) => {
  await page.goto('/')
  await page.locator('header .search').click()
  const input = page.getByRole('combobox', { name: 'Search Postie' })
  await input.fill('no_such_resource_321')
  await input.press('Enter')
  await expect(input).toBeFocused()
  await expect(page.getByText('No results found.')).toBeVisible()
  await input.clear()
  const count = await page.getByRole('option').count()
  expect(count).toBeGreaterThan(1)
  await input.press('ArrowUp')
  await expect(input).toHaveAttribute('aria-activedescendant', 'result-' + (count - 1))
  await input.press('ArrowDown')
  await expect(input).toHaveAttribute('aria-activedescendant', 'result-0')
})

test('cancelled split drags and tiny pointer movements leave the saved size intact', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const split = page.getByRole('separator', { name: 'Resize request and response' })
  await split.press('ArrowDown')
  const ratio = (await split.getAttribute('aria-valuenow'))!
  const box = await visibleBox(split)
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  await split.dispatchEvent('pointerdown', { button: 2 })
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 1)
  await expect(page.locator('.panes')).not.toHaveClass(/dragging/)
  await page.mouse.move(x, y + 80)
  await expect(page.locator('.panes')).toHaveClass(/dragging/)
  await split.dispatchEvent('pointercancel', { pointerId: 1 })
  await page.mouse.up()
  await expect(split).toHaveAttribute('aria-valuenow', ratio)
  await expect(page.locator('.panes')).not.toHaveClass(/dragging/)
})

test('URL suggestions handle unmatched variables, composition and caret movement', async ({ page }) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  const popup = page.locator('.variables-popup')
  await url.fill('{{missingVariableHere')
  await expect(popup).toHaveCount(0)
  await url.fill('{{base')
  await expect(popup).toBeVisible()
  await url.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await expect(url).toHaveValue('{{base')
  await expect(popup).toBeVisible()
  await url.press('ArrowLeft')
  await expect(popup).toHaveCount(0)
  await expect(url).toHaveValue('{{base')
})

test('a slow data file cannot replace a newer runner selection', async ({ page }) => {
  await page.goto('/')
  await newConfiguration(page)
  const panel = page.getByRole('region', { name: 'Collection Runner' })
  const collection = panel.getByRole('combobox', { name: 'Collection', exact: true })
  await collection.click()
  await collection.click()
  await expect(collection).toHaveAttribute('aria-expanded', 'false')
  await collection.press('Control+a')
  await expect(collection).toHaveAttribute('aria-expanded', 'false')
  await choose(collection, 'Storefront API')
  await page.evaluate(() => {
    const read = File.prototype.text
    File.prototype.text = function () {
      if (this.name === 'slow.json')
        return new Promise((resolve) => {
          window.releaseFile = resolve
        })
      return read.call(this)
    }
  })
  const input = panel.locator('input[type=file]')
  const upload = (name: string, data: string) =>
    input.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(data) })
  await upload('slow.json', '[{}]')
  await upload('latest.json', '[{},{}]')
  const iterations = panel.getByLabel('Iterations', { exact: true })
  await expect(iterations).toHaveValue('2')
  await page.evaluate(() => window.releaseFile('[{}]'))
  await expect(iterations).toHaveValue('2')
  await expect(panel.getByLabel('Replace data file')).toContainText('latest.json')
})

test('captures distinguish duplicate matches from missing fields and warn about environment precedence', async ({
  page,
}) => {
  const body = [
    { name: 'Ada', id: 17 },
    { name: 'Ada', id: null },
  ]
  const result = {
    id: 'list-products',
    name: 'People',
    method: 'GET',
    url: 'http://localhost',
    code: 200,
    status: 'OK',
    body: JSON.stringify(body),
    tests: [],
    logs: [],
    headers: [],
    ms: 1,
    bytes: JSON.stringify(body).length,
  }
  await page.route('**/api/run', (r) => {
    const { collection, environment } = r.request().postDataJSON()
    const done = { values: environment.values, variables: collection.variable || [] }
    return r.fulfill({ body: JSON.stringify({ result }) + '\n' + JSON.stringify({ done }) + '\n' })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const response = page.locator('.response')
  await expect(response).toContainText('Ada')
  await response.getByLabel('Capture value').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .locator('.fieldList')
    .getByRole('button', { name: /\[0\].id / })
    .click()
  await dialog.getByRole('button', { name: 'Conditions', exact: true }).click()
  const value = dialog.getByLabel('Condition value 1', { exact: true })
  await value.fill('Ad')
  await value.press('ArrowDown')
  await value.press('Enter')
  await expect(dialog).toContainText('2 matches · Refine')
  await choose(dialog.getByLabel('If several match'), 'Use last match')
  await expect(dialog).toContainText('Field is missing or null')
  await choose(dialog.getByLabel('If several match'), 'Use first match')
  await expect(dialog.locator('.capturePreview code')).toHaveText('17')
  await dialog.getByLabel('Variable name').fill('baseUrl')
  await expect(dialog).toContainText('overwrite the current value')
  await choose(dialog.getByLabel('Save to'), 'Collection · session only')
  await expect(dialog).toContainText('overrides this collection variable')
})

test('renaming a request ignores composition and Escape discards the edit', async ({ page }) => {
  await page.goto('/')
  const name = page.locator('.crumbs strong')
  await name.dblclick()
  const edit = page.getByLabel('Rename tab')
  await edit.pressSequentially('Draft')
  await edit.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await expect(edit).toHaveValue('Draft')
  await edit.press('Escape')
  await expect(name).toHaveText('Get all products')
  await expect(page.locator('.filetab.current .dirty')).toHaveCount(0)
})

test('keyboard runner order and per-request detail selections reset with the collection', async ({
  page,
}) => {
  await page.goto('/')
  await newConfiguration(page)
  const panel = page.getByRole('region', { name: 'Collection Runner' })
  const collection = panel.getByRole('combobox', { name: 'Collection', exact: true })
  await choose(collection, 'Storefront API')
  const groups = panel.locator('.runFolder button')
  await groups.first().press('Alt+ArrowUp')
  await expect(groups).toHaveText(['Products', 'Orders', 'Customers'])
  await groups.first().press('Alt+ArrowDown')
  await expect(groups).toHaveText(['Orders', 'Products', 'Customers'])
  for (const field of ['Request', 'Response']) {
    await choose(panel.getByLabel(field + ' details', { exact: true }), 'Selected requests')
    const all = panel.getByLabel('Keep ' + field.toLowerCase() + ' details for all included requests')
    await all.check()
    await all.uncheck()
    await all.check()
  }
  await choose(collection, 'Authentication')
  await choose(collection, 'Storefront API')
  await expect(groups).toHaveText(['Products', 'Orders', 'Customers'])
  for (const side of ['request', 'response'])
    await expect(panel.getByLabel('Keep ' + side + ' details for Create product')).not.toBeChecked()
})

test('a second notification gets its own full dismissal delay', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  await url.clear()
  const send = page.getByRole('button', { name: 'Send', exact: true })
  const toast = page.locator('.toast')
  await send.click()
  await expect(toast).toContainText('Enter a URL')
  await page.clock.fastForward(2500)
  await send.click()
  await page.clock.fastForward(1500)
  await expect(toast).toContainText('Enter a URL')
  await page.clock.fastForward(2100)
  await expect(toast).toHaveCount(0)
})
