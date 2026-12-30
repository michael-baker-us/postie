import { test, expect } from './test'

const petstore = 'https://petstore3.swagger.io/api/v3/pet/findByStatus?status=available'
const command = `curl -X 'GET' \\
  '${petstore}' \\
  -H 'accept: application/json'`

test('Import reads a multiline cURL request into an unsent draft', async ({ page }) => {
  await page.goto('/')
  const requests: string[] = []
  await page.route('**/api/run', (route) => {
    requests.push(route.request().url())
    return route.abort()
  })
  await page.locator('header').getByRole('button', { name: 'Import' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import' })
  const paste = dialog.getByLabel('Import source')
  await expect(paste).toBeFocused()
  await paste.fill("curl -X GET 'https://example.org")
  const submit = dialog.getByRole('button', { name: 'Import cURL' })
  await submit.click()
  await expect(dialog.getByRole('alert')).toContainText('Unclosed quote')
  await paste.fill(command)
  await expect(dialog.getByRole('alert')).toHaveCount(0)
  await dialog.screenshot({ path: 'test-results/import-curl.png' })
  await submit.click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByLabel('HTTP method')).toHaveText('GET')
  await expect(page.getByLabel('Request URL')).toHaveValue(petstore)
  await expect(page.locator('.filetab.current .dirty')).toBeVisible()
  const request = page.locator('.request')
  const key = request.getByLabel('Key 1', { exact: true })
  const value = request.getByLabel('Value 1', { exact: true })
  await expect(key).toHaveValue('status')
  await expect(value).toHaveValue('available')
  await value.fill('pending')
  await expect(page.getByLabel('Request URL')).toHaveValue(petstore.replace('available', 'pending'))
  await request.getByRole('button', { name: /Headers/ }).click()
  await expect(key).toHaveValue('accept')
  await expect(value).toHaveValue('application/json')
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('dialog', { name: 'Save request' })).toBeVisible()
  expect(requests).toEqual([])
})

test('URL paste preserves edits, reuses an empty tab and leaves ordinary pastes alone', async ({
  page,
}) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  const paste = (text: string) =>
    url.evaluate((input, source) => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', source)
      return input.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
      )
    }, text)
  await url.fill('{{baseUrl}}/edited')
  expect(await paste('https://example.com')).toBe(true)
  expect(await paste('curl -X POST')).toBe(false)
  await expect(page.locator('.toast')).toContainText('URL')
  await expect(url).toHaveValue('{{baseUrl}}/edited')
  expect(await paste(command)).toBe(false)
  await expect(url).toHaveValue(petstore)
  await page.locator('.filetab').getByText('Get all products').click()
  await expect(url).toHaveValue('{{baseUrl}}/edited')
  await page.keyboard.press('Control+n')
  await expect(url).toHaveValue('')
  const tabs = page.locator('.filetab')
  const count = await tabs.count()
  await paste(`curl --json '{"name":"Tea"}' '{{baseUrl}}/products'`)
  await expect(tabs).toHaveCount(count)
  await expect(url).toHaveValue('{{baseUrl}}/products')
  await expect(page.getByLabel('HTTP method')).toHaveText('POST')
  const request = page.locator('.request')
  await request.getByRole('button', { name: 'Body' }).click()
  await expect(request.locator('.cm-content')).toHaveText('{"name":"Tea"}')
})

test('a cURL file opens a request that can be sent to the local sample API', async ({ page }) => {
  await page.goto('/')
  await page.locator('header').getByRole('button', { name: 'Import' }).click()
  const dialog = page.getByRole('dialog', { name: 'Import' })
  const file = {
    name: 'products.curl',
    mimeType: 'text/plain',
    buffer: Buffer.from("curl '{{postieOrigin}}/demo/products/2' -H 'Accept: application/json'"),
  }
  const input = dialog.locator('input[type=file]')
  await input.setInputFiles([file, { ...file, name: 'copy.curl' }])
  await expect(dialog.getByRole('alert')).toContainText('one cURL command')
  await input.setInputFiles(file)
  await expect(page.getByLabel('Request URL')).toHaveValue('{{postieOrigin}}/demo/products/2')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toContainText('Mechanical Keyboard')
})
