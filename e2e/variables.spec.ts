import { test, expect } from './test'

test('suggests variables in the URL and keeps Params in sync', async ({ page }) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  const list = page.getByRole('listbox')
  await url.fill('{{')
  await expect(list.getByRole('option', { name: 'baseUrl' })).toHaveAttribute('aria-selected', 'true')
  await url.pressSequentially('ba')
  await url.press('Enter')
  await expect(url).toHaveValue('{{baseUrl}}')
  await expect(list).toHaveCount(0)
  await url.pressSequentially('/products?id={{$uu')
  await expect(list.getByRole('option', { name: '$uuid' })).toBeVisible()
  await url.press('Tab')
  await expect(url).toHaveValue('{{baseUrl}}/products?id={{$uuid}}')
  const value = page.getByLabel('Value 1', { exact: true })
  await expect(value).toHaveValue('{{$uuid}}')
  await value.fill('{{time')
  await expect(list.getByRole('option', { name: '$timestamp' })).toBeVisible()
  await value.press('ArrowDown')
  await expect(list.getByRole('option', { name: '$isoTimestamp' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await value.press('ArrowUp')
  await value.press('Enter')
  await expect(url).toHaveValue('{{baseUrl}}/products?id={{$timestamp}}')
  await url.press('End')
  await url.pressSequentially('&name={{random')
  await url.press('Escape')
  await expect(list).toHaveCount(0)
  await url.press('Control+Space')
  await list.getByRole('option', { name: '$randomFullName' }).click()
  await expect(url).toHaveValue('{{baseUrl}}/products?id={{$timestamp}}&name={{$randomFullName}}')
  await url.fill('{{missing}}/products')
  await expect(page.locator('.url mark.unresolved')).toHaveText('{{missing}}')
})

test('raw payload accepts dynamic tokens at the caret and sends resolved values', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.getByRole('button', { name: 'Body', exact: true }).first().click()
  const editor = page.locator('.bodyeditor .cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"id":"","name":"Sample"}')
  await page.keyboard.press('Home')
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight')
  await page.keyboard.type('{{$uu')
  const list = page.getByRole('listbox')
  await expect(list.getByRole('option', { name: '$uuid' })).toBeVisible()
  await page.screenshot({ path: 'test-results/body-variables.png' })
  await page.keyboard.press('Enter')
  await expect(editor).toHaveText('{"id":"{{$uuid}}","name":"Sample"}')
  await expect(editor.locator('.variable-token').first()).toHaveAttribute('data-variable', '$uuid')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('201 Created')).toBeVisible()
  await expect(page.locator('.response .cm-content')).toContainText(
    /[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[\da-f]{4}-[\da-f]{12}/,
  )
})

test('prioritizes active scope and masks secrets in the prompt', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Import', { exact: true }).click()
  const file = (name: string, value: unknown) => ({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(value)),
  })
  await page.locator('input[type=file]').setInputFiles([
    file('sample.json', {
      name: 'Sample',
      values: [
        { key: 'customer_id', value: '123456' },
        { key: 'hidden', value: 'testHidden', type: 'secret' },
        { key: 'customer_disabled', value: 'disabled', enabled: false },
      ],
    }),
    file('sales.json', {
      info: { name: 'Sales' },
      variable: [{ key: 'customer_id', value: '123' }],
      item: [{ name: 'Customer', request: 'http://localhost/?customer_id=' }],
    }),
  ])
  const value = page.getByLabel('Value 1', { exact: true })
  await expect(page.getByLabel('Request URL')).toHaveValue('http://localhost/?customer_id=')
  await value.pressSequentially('{{cu')
  const list = page.getByRole('listbox')
  await expect(list.getByRole('option', { name: 'customer_id' })).toHaveCount(2)
  await expect(list.getByRole('option').first()).toContainText('123456')
  await expect(list.getByRole('option', { name: '$randomCurrencyName' })).toBeVisible()
  await expect(list).not.toContainText('customer_disabled')
  await expect(list.getByLabel('Overridden')).toBeVisible()
  await page.screenshot({ path: 'test-results/variables.png' })
  await value.fill('{{hidden')
  await expect(list).not.toContainText('testHidden')
  await page.keyboard.down('Control')
  await expect(list).toContainText('testHidden')
  await page.keyboard.up('Control')
  await expect(list).not.toContainText('testHidden')
  await list.getByLabel('Show value').click()
  await expect(list).toContainText('testHidden')
  await value.press('Enter')
  await expect(value).toHaveValue('{{hidden}}')
})

test('hover shows value and scope, editing existing tokens preserves the rest of the URL', async ({
  page,
}) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  await url.fill('{{baseUrl}}/orders')
  await url.hover({ position: { x: 30, y: 15 } })
  await expect(page.getByRole('tooltip')).toContainText('Environment')
  await expect(page.getByRole('tooltip')).toContainText('{{postieOrigin}}/demo')
  await url.press('Home')
  await url.press('ArrowRight')
  await url.press('ArrowRight')
  await url.pressSequentially('$tim')
  await url.press('Enter')
  await expect(url).toHaveValue('{{$timestamp}}/orders')
  await page.locator('header').getByLabel('Settings').click()
  await page.getByLabel('Variable autocomplete').uncheck()
  await page.getByRole('dialog').getByLabel('Close').click()
  await url.fill('{{$guid')
  await expect(page.getByRole('listbox')).toHaveCount(0)
})

test('supports form values and bulk payload edits', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.getByRole('button', { name: 'Body', exact: true }).first().click()
  await page.getByText('x-www-form-urlencoded').click()
  await page.getByLabel('Key 1', { exact: true }).fill('tracking')
  const value = page.getByLabel('Value 1', { exact: true })
  await value.fill('{{$randomU')
  await page.getByRole('option', { name: '$randomUUID', exact: true }).click()
  await expect(value).toHaveValue('{{$randomUUID}}')
  await page.getByText('Bulk Edit').click()
  await page.keyboard.press('End')
  await page.keyboard.type('-{{$tim')
  await expect(page.getByRole('option', { name: '$timestamp' })).toBeVisible()
  await page.keyboard.press('Tab')
  await page.getByText('Apply changes').click()
  await expect(value).toHaveValue('{{$randomUUID}}-{{$timestamp}}')
})
