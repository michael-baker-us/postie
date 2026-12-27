import type { Page } from '@playwright/test'
import { test, expect } from './test'

const open = (page: Page) => page.getByLabel('Generate code').click()
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Code snippet' })
const toggle = (page: Page) => dialog(page).getByRole('switch', { name: 'Use environment values' })
const preview = (page: Page) => dialog(page).locator('pre')
const close = (page: Page) => dialog(page).getByLabel('Close').click()

test('cURL resolves the active environment on demand and copies exactly the displayed command', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          window.copiedSnippet = text
        },
      },
    })
  })
  await page.route('**/api/load', async (route) => {
    const response = await route.fetch({
      headers: {
        ...route.request().headers(),
        origin: new URL(route.request().url()).origin,
        'sec-fetch-site': 'same-origin',
      },
    })
    const data = await response.json()
    data.environments
      .find((e: { id: string }) => e.id === 'development')
      .values.push(
        { key: 'token', value: "O'Neil $HOME", type: 'secret' },
        { key: 'name', value: 'sample' },
        { key: 'disabled', value: 'do not show', disabled: true },
        { key: 'loop', value: '{{loop}}' },
      )
    const { request } = data.collections
      .find((c: { id: string }) => c.id === 'store')
      .item[0].item.find((r: { id: string }) => r.id === 'create-product')
    request.header.push({ key: 'Authorization', value: 'Bearer {{token}}' })
    request.body.raw = '{"name":"{{name}}","placeholder":"{{unknown}}","id":"{{$uuid}}"}'
    await route.fulfill({ response, json: data })
  })
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  const url = '{{baseUrl}}/products?test={{disabled}}&cycle={{loop}}'
  await page.getByLabel('Request URL').fill(url)
  await open(page)
  const snippet = preview(page)
  await expect(toggle(page)).not.toBeChecked()
  const template = (await snippet.textContent())!
  expect(template).toContain(url)
  expect(template).toContain('Bearer {{token}}')
  expect(template).toContain('"{{name}}"')
  await dialog(page).screenshot({ path: 'test-results/snippet-names.png' })
  await toggle(page).click()
  const resolved = (await snippet.textContent())!
  expect(resolved).toContain(
    new URL(page.url()).origin + '/demo/products?test={{disabled}}&cycle={{loop}}',
  )
  expect(resolved).toContain("Bearer O'\\''Neil $HOME")
  expect(resolved).toContain('"name":"sample"')
  expect(resolved).toContain('{{unknown}}')
  expect(resolved).toContain('{{$uuid}}')
  await dialog(page).screenshot({ path: 'test-results/snippet-values.png' })
  const copy = async (expected: string) => {
    await dialog(page).getByRole('button', { name: 'Copy', exact: true }).click()
    await expect(dialog(page).getByRole('button', { name: 'Copied' })).toBeVisible()
    expect(await page.evaluate(() => window.copiedSnippet)).toBe(expected)
  }
  await copy(resolved)
  await toggle(page).click()
  await expect(snippet).toHaveText(template)
  await copy(template)
  await toggle(page).click()
  await close(page)
  await expect(page.getByLabel('Request URL')).toHaveValue(url)
  await open(page)
  await expect(toggle(page)).not.toBeChecked()
  await expect(snippet).toHaveText(template)
})

test('cURL keeps variable names when no environment is selected', async ({ page }) => {
  await page.goto('/')
  await page.locator('.environment').getByText('Development').click()
  await page.getByRole('button', { name: 'No environment' }).click()
  await open(page)
  await expect(toggle(page)).toBeDisabled()
  await expect(preview(page)).toContainText('{{baseUrl}}')
})

test('form values in the snippet resolve without editing the request', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  const request = page.locator('.request')
  await request.getByRole('button', { name: 'Body', exact: true }).click()
  for (const [mode, flag] of [
    ['form-data', '--form-string'],
    ['x-www-form-urlencoded', '--data-urlencode'],
  ]) {
    await request.getByText(mode, { exact: true }).click()
    await request.getByLabel('Key 1', { exact: true }).fill('endpoint')
    const value = request.getByLabel('Value 1', { exact: true })
    await value.fill('{{baseUrl}}')
    await open(page)
    await expect(preview(page)).toContainText(flag + " 'endpoint={{baseUrl}}'")
    await toggle(page).click()
    await expect(preview(page)).toContainText(
      flag + " 'endpoint=" + new URL(page.url()).origin + "/demo'",
    )
    await close(page)
    await expect(value).toHaveValue('{{baseUrl}}')
  }
})
