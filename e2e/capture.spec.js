import { test, expect } from '@playwright/test'

test('capture an array field, save immediately, refresh on send and remove the rule', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByText('Import', { exact: true }).click()
  const file = (name, value) => ({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(value)),
  })
  await page.locator('input[type=file]').setInputFiles([
    file('env.json', { name: 'Picker', values: [{ key: 'base', value: '{{postieOrigin}}/demo' }] }),
    file('capture.json', {
      info: { name: 'Capture tests' },
      item: [{ name: 'Paged products', request: '{{base}}/products?limit=1&page=1' }],
    }),
  ])
  const url = page.getByLabel('Request URL')
  const send = page.getByRole('button', { name: 'Send', exact: true })
  const dialog = page.getByRole('dialog')
  const response = page.locator('.response .cm-content')
  await expect(url).toHaveValue('{{base}}/products?limit=1&page=1')
  await send.click()
  await expect(response).toContainText('Wireless Headphones')
  await page.getByRole('button', { name: 'Save as variable' }).click()
  await page.getByLabel('Find response field').fill('data[0].id')
  await dialog.getByRole('button', { name: /data\[0\].id/ }).click()
  await expect(dialog.getByLabel('Variable name')).toHaveValue('id')
  await dialog.getByLabel('Variable name').fill('productId')
  await page.screenshot({ path: 'test-results/capture.png' })
  await dialog.getByText('Save variable').click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await expect(url).toHaveValue('{{base}}/products?limit=1&page=1')
  await page.getByTitle('Environment quick look').click()
  await expect(dialog.locator('.shortcut').filter({ hasText: 'productId' }).locator('code')).toHaveText(
    '1',
  )
  await page.keyboard.press('Escape')
  await url.fill('{{base}}/products?limit={{productId}}&page=2')
  await send.click()
  await expect(response).toContainText('Mechanical Keyboard')
  await expect(response).not.toContainText('Canvas Backpack')
  await page.getByTitle('Environment quick look').click()
  await expect(dialog.locator('.shortcut').filter({ hasText: 'productId' }).locator('code')).toHaveText(
    '2',
  )
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Scripts' }).click()
  await page.getByRole('button', { name: 'Post-response' }).click()
  await expect(page.locator('.captureRules')).toContainText('data[0].id → {{productId}}')
  await page.getByTitle('Remove capture for productId').click()
  await page.getByLabel('Add snippet').selectOption('Check status 200')
  await expect(page.locator('.scripts .cm-content')).toContainText('pm.response.to.have.status(200)')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to local files')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Scripts' }).click()
  await page.getByRole('button', { name: 'Post-response' }).click()
  await expect(page.locator('.captureRules')).not.toContainText('productId')
})

test('right-click a JSON value for a one-time collection variable and capture a header', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const response = page.locator('.response .cm-content')
  await response.getByText('"Wireless Headphones"', { exact: true }).first().click({ button: 'right' })
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('data[0].name')
  await dialog.getByLabel('Variable name').fill('productName')
  await dialog.getByLabel('Save to').selectOption('collection')
  await dialog.getByRole('checkbox').uncheck()
  await dialog.getByText('Save variable').click()
  await expect(dialog).toHaveCount(0)
  const url = page.getByLabel('Request URL')
  await url.fill('{{baseUrl}}/products?name={{prod')
  await page.getByRole('option', { name: 'productName', exact: true }).click()
  await expect(url).toHaveValue('{{baseUrl}}/products?name={{productName}}')
  await expect(page.locator('.url mark.unresolved')).toHaveCount(0)
  await page.locator('.responsebar').getByText('Headers').click()
  await page.getByTitle(/^Save content-type as variable$/i).click()
  await expect(dialog).toContainText('application/json')
  await dialog.getByLabel('Save to').selectOption('collection')
  await dialog.getByRole('checkbox').uncheck()
  await dialog.getByText('Save variable').click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Scripts' }).click()
  await page.getByRole('button', { name: 'Post-response' }).click()
  await expect(page.locator('.captureRules code')).toHaveCount(0)
})

test('match an item by multiple fields, preview and edit the saved rule', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Import', { exact: true }).click()
  const file = (name, value) => ({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(value)),
  })
  await page.locator('input[type=file]').setInputFiles([
    file('filter-env.json', {
      name: 'Filter demo',
      values: [{ key: 'origin', value: '{{postieOrigin}}' }],
    }),
    file('filter.json', {
      info: { name: 'Conditional captures' },
      item: [{ name: 'Find a product', request: '{{origin}}/demo/products' }],
    }),
  ])
  const send = page.getByRole('button', { name: 'Send', exact: true })
  const dialog = page.getByRole('dialog')
  const preview = dialog.locator('.capturePreview')
  await send.click()
  await page.getByRole('button', { name: 'Save as variable' }).click()
  await dialog.screenshot({ path: 'test-results/field-picker.png' })
  await dialog.getByLabel('Filter by type').selectOption('number')
  const search = dialog.getByLabel('Find response field')
  await search.fill('.id')
  await expect(dialog.locator('.fieldList button')).toHaveCount(5)
  await search.press('ArrowDown')
  await search.press('ArrowDown')
  await search.press('Enter')
  await expect(dialog).toContainText('data[2].id')
  await dialog.getByLabel('Variable name').fill('chosenProduct')
  await dialog.getByRole('button', { name: 'Conditions' }).click()
  await dialog.getByLabel('Condition field 1').selectOption({ label: 'category' })
  await dialog.getByLabel('Condition value 1').fill('Electronics')
  await expect(preview).toContainText('2 matches')
  await dialog.getByLabel('If several match').selectOption('last')
  await expect(preview.locator('code')).toHaveText('2')
  await dialog.getByLabel('If several match').selectOption('unique')
  await dialog.getByText('Add condition').click()
  await dialog.getByLabel('Condition field 2').selectOption({ label: 'price' })
  await dialog.getByLabel('Comparison 2').selectOption('lt')
  await dialog.getByLabel('Condition value 2').fill('100')
  await expect(preview).toContainText('1 match · data[1].id')
  await expect(preview.locator('code')).toHaveText('2')
  await dialog.screenshot({ path: 'test-results/match-conditions.png' })
  await dialog.getByText('Save variable', { exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.reload()
  await send.click()
  await expect(page.locator('.response .cm-content')).toContainText('Mechanical Keyboard')
  await page.getByRole('button', { name: 'Scripts' }).click()
  await page.getByRole('button', { name: 'Post-response' }).click()
  await expect(page.locator('.captureRules')).toContainText(
    'category equals Electronics and price less than 100',
  )
  await page.getByTitle('Edit capture for chosenProduct').click()
  await expect(dialog.getByLabel('Condition value 2')).toHaveValue('100')
  await dialog.getByLabel('Condition value 2').fill('1')
  await expect(preview).toContainText('No match')
  await dialog.getByRole('button', { name: 'Save rule' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.captureRules code')).toHaveCount(1)
  await page.getByTitle('Environment quick look').click()
  await expect(
    dialog.locator('.shortcut').filter({ hasText: 'chosenProduct' }).locator('code'),
  ).toHaveText('2')
})

test('response search is inline, navigates matches and opens the matching variable field', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const response = page.locator('.response')
  await response.getByTitle('Search response').click()
  const find = response.getByRole('search')
  const input = find.getByLabel('Find in response')
  await expect(input).toBeFocused()
  await input.fill('electronics')
  await expect(find).toContainText('1 of 2')
  await input.press('Enter')
  await expect(find).toContainText('2 of 2')
  await input.press('Shift+Enter')
  await expect(find).toContainText('1 of 2')
  await find.getByTitle('Match case').click()
  await expect(find).toContainText('No matches')
  await input.fill('Electronics')
  await expect(find).toContainText('1 of 2')
  await find.getByTitle('Regular expression').click()
  await input.fill('[')
  await expect(find).toContainText('Invalid pattern')
  await input.fill('Electro.*?ics')
  await expect(find).toContainText('1 of 2')
  await find.getByTitle('Next match (Enter)').click()
  await expect(find).toContainText('2 of 2')
  await response.screenshot({ path: 'test-results/search-response.png' })
  await find.getByTitle('Save matching field as variable').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.sourceLine')).toHaveText(/data\[1\].category/)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(input).toHaveValue('Electro.*?ics')
  await input.press('Escape')
  await expect(find).toHaveCount(0)
  await response.locator('.cm-content').press('ControlOrMeta+f')
  await expect(input).toBeFocused()
  await find.getByTitle('Close search (Esc)').click()
  await expect(find).toHaveCount(0)
})

test('the field picker fills the request area and keeps filters on narrow layouts', async ({ page }) => {
  await page.goto('/')
  const response = page.locator('.response')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const open = response.getByRole('button', { name: 'Save as variable' })
  await open.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  expect((await dialog.boundingBox()).width).toBeCloseTo(
    (await page.locator('main').boundingBox()).width,
    0,
  )
  expect((await dialog.locator('.fieldList').boundingBox()).height).toBeGreaterThan(500)
  await page.setViewportSize({ width: 1050, height: 710 })
  await dialog.getByLabel('Filter by type').selectOption('number')
  const input = dialog.getByLabel('Find response field')
  await input.fill('.price')
  await input.press('Enter')
  await expect(dialog.getByLabel('Variable name')).toHaveValue('price')
  await expect(input).toBeHidden()
  await dialog.getByText('Change field').click()
  await expect(input).toHaveValue('.price')
  await expect(dialog.getByLabel('Filter by type')).toHaveValue('number')
  await dialog.getByTitle('Back to response').click()
  await expect(response.getByText('200 OK')).toBeVisible()
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  await response.getByTitle('Search response').click()
  await response.getByLabel('Find in response').fill('id')
  await expect(response.getByRole('search')).toContainText('1 of 5')
  await response.screenshot({ path: 'test-results/search-narrow.png' })
})
