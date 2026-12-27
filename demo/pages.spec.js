import { expect, test } from '../e2e/test'
import { choose } from '../e2e/dropdown'

test('the public build is self-contained and cannot send traffic to an entered URL', async ({
  page,
  baseURL,
}) => {
  const unexpected = []
  page.on('request', (request) => {
    if (
      !request.url().startsWith(baseURL) ||
      request.method() !== 'GET' ||
      request.url().includes('/api/')
    )
      unexpected.push(request.url())
  })
  await page.goto('./')
  await expect(page.locator('.demoNotice')).toBeVisible()
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Temporary demo workspace')
  await page.keyboard.press('Escape')
  const response = page.locator('.response .cm-content')
  const url = page.getByLabel('Request URL')
  const send = page.getByRole('button', { name: 'Send', exact: true })
  await expect(response).toContainText('Mechanical Keyboard')
  await page.getByRole('button', { name: 'Capture value' }).click()
  const form = page.getByRole('dialog')
  await form.getByLabel('Find response field').fill('data[1].id')
  await form.getByLabel('Find response field').press('Enter')
  await form.getByLabel('Variable name').fill('chosenId')
  await form.getByText('Save variable', { exact: true }).click()
  await url.fill('{{baseUrl}}/products/{{chosenId}}')
  await send.click()
  await expect(response).not.toContainText('Wireless Headphones')
  await expect(response).toContainText('Mechanical Keyboard')
  await url.fill('https://example.invalid/demo/products')
  await send.click()
  await expect(page.getByRole('status')).toContainText('Demo only')
  expect(unexpected).toEqual([])
  expect(await page.evaluate(() => localStorage.length)).toBe(0)
})

test('the runner uses sample data and supports temporary saved runs', async ({ page }) => {
  await page.goto('./')
  await page.locator('header .runner').click()
  const dialog = page.getByRole('dialog')
  await choose(dialog.getByLabel('Collection', { exact: true }), 'Storefront API')
  await dialog.getByText('Save configuration', { exact: true }).click()
  await dialog.getByLabel('Configuration name').fill('Sample run')
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog.getByLabel('Record history').check()
  await dialog.getByText('Run Storefront API', { exact: true }).click()
  await expect(dialog.getByText('Run complete')).toBeVisible()
  await expect(dialog.locator('.runItem')).toHaveCount(10)
  await dialog.getByText('Run history', { exact: true }).click()
  await expect(dialog.locator('tbody tr')).toHaveCount(1)
  await page.reload()
  await page.locator('header .runner').click()
  await expect(dialog.getByLabel('Saved configurations')).not.toHaveText('Sample run')
})

test('the tour highlights the visible controls on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 })
  await page.goto('./#tour')
  const tour = page.getByRole('dialog', { name: 'Postie tour' })
  await expect(page.locator('.response')).toContainText('Mechanical Keyboard')
  for (let n = 1; n <= 13; n++) {
    await expect(tour).toContainText(n + ' / 13')
    await expect(page.locator('.tourRing')).toBeInViewport()
    await expect(tour).toBeInViewport({ ratio: 0.99 })
    await tour.getByRole('button', { name: n === 13 ? 'Finish' : 'Next' }).click()
  }
  await expect(tour).toHaveCount(0)
})
