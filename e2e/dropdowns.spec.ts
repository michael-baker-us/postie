import { visibleBox } from './bounds'
import { newConfiguration } from './runner'
import { test, expect } from './test'
import { choose } from './dropdown'

test('request menus follow the theme, support keyboard selection and dismiss without edits', async ({
  page,
}) => {
  await page.goto('/')
  const method = page.getByRole('combobox', { name: 'HTTP method' })
  const list = page.getByRole('listbox')
  await method.click()
  await expect(list.getByRole('option', { selected: true })).toHaveText('GET')
  const light = await list.evaluate((node) => getComputedStyle(node).backgroundColor)
  await page.keyboard.press('End')
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(method).toBeFocused()
  await expect(method).toHaveText('GET')
  await page.getByLabel('Toggle theme').click()
  await method.press('ArrowDown')
  const dark = await list.evaluate((node) => getComputedStyle(node).backgroundColor)
  expect(dark).not.toBe(light)
  expect(dark).toBe(
    await page.locator('.app').evaluate((node) => getComputedStyle(node).backgroundColor),
  )
  await page.screenshot({
    path: 'test-results/method-list.png',
    clip: { x: 260, y: 66, width: 440, height: 390 },
  })
  await page.keyboard.type('pa')
  await page.keyboard.press('Enter')
  await expect(method).toHaveText('PATCH')
  await page.getByRole('button', { name: 'Authorization' }).click()
  await choose(page.getByLabel('Auth Type'), 'API Key')
  await choose(page.getByLabel('Add to'), 'Query Params')
  await expect(page.getByLabel('Add to')).toHaveText('Query Params')
  await method.click()
  await page.getByLabel('Request URL').click()
  await expect(list).toHaveCount(0)
  await expect(page.locator('select, datalist')).toHaveCount(0)
})

test('runner lists fit a small viewport and Escape only dismisses the innermost menu', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 535 })
  await page.goto('/')
  await newConfiguration(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
  const collection = dialog.getByLabel('Collection', { exact: true })
  await collection.click()
  const list = dialog.getByRole('listbox')
  await expect(list).toBeVisible()
  await page.keyboard.press('End')
  const box = await visibleBox(list)
  expect(box.y).toBeGreaterThanOrEqual(7)
  expect(box.y + box.height).toBeLessThanOrEqual(528)
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(collection).toBeFocused()
  await choose(dialog.getByLabel('Environment', { exact: true }), 'No environment')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('variable names are plain text and warn about overwrites without opening a list', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Capture value' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Find response field').fill('data[0].id')
  await dialog.getByRole('button', { name: /data\[0\].id/ }).click()
  const name = dialog.getByRole('textbox', { name: 'Variable name' })
  await expect(name).toHaveValue('id')
  await name.click()
  await expect(dialog.getByRole('listbox')).toHaveCount(0)
  await name.fill('base')
  await name.press('ArrowDown')
  await expect(dialog.getByRole('listbox')).toHaveCount(0)
  await name.fill('baseUrl')
  await expect(dialog.getByText('This will overwrite the current value of {{baseUrl}}.')).toBeVisible()
  await name.fill('customVariableName')
  await expect(dialog.getByText(/overwrite the current value/)).toHaveCount(0)
  await expect(name).toHaveValue('customVariableName')
  await expect(dialog.getByRole('listbox')).toHaveCount(0)
  await expect(dialog.locator('select, datalist')).toHaveCount(0)
})
