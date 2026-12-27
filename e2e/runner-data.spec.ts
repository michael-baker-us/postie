import type { Page } from '@playwright/test'
import { newConfiguration } from './runner'
import { expect, test } from './test'
import { choose } from './dropdown'

async function setup(page: Page) {
  await page.goto('/')
  await newConfiguration(page)
  const panel = page.getByRole('region', { name: 'Collection Runner' })
  await choose(panel.getByRole('combobox', { name: 'Collection', exact: true }), 'Storefront API')
  return {
    panel,
    run: panel.getByRole('button', { name: 'Run Storefront API' }),
    upload: (name: string, text: string) =>
      panel.locator('input[type=file]').setInputFiles({
        name,
        mimeType: 'application/octet-stream',
        buffer: Buffer.from(text),
      }),
  }
}

test('CSV and JSON data resolve in requests and scripts across reruns and replacements', async ({
  page,
  baseURL,
}) => {
  await page.route('**/api/load', async (route) => {
    const response = await route.fetch({
      headers: { ...route.request().headers(), origin: baseURL!, 'sec-fetch-site': 'same-origin' },
    })
    const ws = await response.json()
    ws.example = false
    const store = ws.collections.find((c: { id: string }) => c.id === 'store')
    const product = store.item[0].item.find((r: { id: string }) => r.id === 'get-product')
    store.item = [product]
    product.request.url = '{{baseUrl}}/products/{{id}}'
    product.event = [
      {
        listen: 'test',
        script: {
          exec: [
            'pm.test("current product", () => {',
            '  pm.expect(pm.response.json().id).to.equal(Number(pm.iterationData.get("id")))',
            '  pm.expect(pm.iterationData.get("label")).to.equal(["A, B", "C"][pm.info.iteration])',
            '})',
          ],
        },
      },
    ]
    await route.fulfill({ json: ws })
  })
  const { panel, run, upload } = await setup(page)
  await expect(panel.locator('input[type=file]')).toHaveAttribute('accept', '.csv,.json')
  await upload('products.CSV', '\uFEFFid, label\r\n01,"A, B"\r\n\r\n2,C\r\n')
  await expect(panel.getByText('2 rows')).toBeVisible()
  await expect(panel.getByLabel('Iterations', { exact: true })).toHaveValue('2')
  for (const button of [run, panel.getByRole('button', { name: 'Rerun' })]) {
    await button.click()
    await expect(panel.getByText('Run complete')).toBeVisible()
    await expect(panel.locator('.runUrl')).toContainText(['/products/01', '/products/2'])
    await expect(panel.getByText('2 passed', { exact: true })).toBeVisible()
  }
  await panel.getByRole('button', { name: 'Configure run' }).click()
  await expect(panel.getByLabel('Replace data file')).toContainText('products.CSV')
  await upload('products.json', '[{"id":3,"label":"A, B"}]')
  await expect(panel.getByText('1 row')).toBeVisible()
  await run.click()
  await expect(panel.getByText('Run complete')).toBeVisible()
  await expect(panel.locator('.runUrl')).toHaveCount(1)
  await expect(panel.locator('.runUrl')).toContainText('/products/3')
  await expect(panel.getByText('1 passed', { exact: true })).toBeVisible()
})

test('invalid data files block runs until removed or replaced', async ({ page }) => {
  const { panel, run, upload } = await setup(page)
  for (const [name, text, message] of [
    ['bad.json', '[', 'Invalid JSON'],
    ['empty.csv', 'id,label\n', 'at least one data row'],
    ['duplicate.csv', 'id,id\n1,2', 'unique'],
    ['blank.csv', 'id,\n1,2', 'nonempty'],
    ['short.csv', 'id,label\n1', 'line 2'],
    ['quotes.csv', 'id,label\n1,"unclosed', 'line 2'],
    ['data.txt', 'id\n1', 'Choose a .csv or .json'],
  ]) {
    await upload(name, text)
    await expect(panel.getByRole('alert')).toContainText(message)
    await expect(run).toBeDisabled()
  }
  await panel.getByLabel('Remove data file').click()
  await expect(panel.getByRole('alert')).toHaveCount(0)
  await expect(run).toBeEnabled()
})
