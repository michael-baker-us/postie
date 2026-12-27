import type { Page, Locator } from '@playwright/test'
import { tryPetstore } from './petstore'
import { test, expect } from './workspace'
import { choose } from './dropdown'
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true })
const source = `# server documentation
openapi: 3.1.0
info:
  title: Catalog API
  version: 2.1.0
  description: Manage the products and orders in your store.
servers:
  - url: https://catalog.example.org/v2
  - url: https://sandbox.example.org/v2
paths:
  /products:
    get:
      tags: [Products]
      summary: List products
      responses:
        '200': { description: Product list }
    post:
      tags: [Products]
      operationId: createProduct
      summary: Create a product
      security: [{session: []}]
      parameters:
        - {name: X-Region, in: header, required: true, schema: {type: string, default: eu}, description: Warehouse region}
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/Product' }
          text/csv:
            examples:
              Small: {value: "Tea,5"}
              Large:
                value: |
                  name,price
                  Coffee,12
      responses:
        '201':
          description: Product created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Product' }
        '400': {description: Invalid price}
  /products/{id}:
    parameters:
      - { name: id, in: path, required: true, example: 42 }
    get:
      tags: [Products]
      summary: Get product
      responses:
        '200': {description: Product}
  /orders:
    get:
      tags: [Orders]
      summary: Find orders
      responses:
        '200': {description: Found}
components:
  securitySchemes:
    session: {type: http, scheme: bearer}
  schemas:
    Product:
      type: object
      properties:
        id: { type: integer, readOnly: true, example: 42 }
        name: { type: string, example: Coffee }
        price: { type: number, example: 12 }
`
test('specs are read-only, open editable drafts, save requests and create independent collections', async ({
  page,
}) => {
  await expect(page.getByLabel('Request URL')).toBeVisible()
  const calls: string[] = []
  page.on('request', (r) => {
    if (/\/api\/run$|example\.org/.test(r.url())) calls.push(r.url())
  })
  const panel = page.getByRole('region', { name: 'API specifications' })
  await button(page, 'Specs').click()
  await button(page, 'Import spec').click()
  await page
    .locator('.drop input')
    .setInputFiles({ name: 'catalog.yml', mimeType: 'application/yaml', buffer: Buffer.from(source) })
  await expect(panel.getByRole('heading', { name: 'Catalog API' })).toBeVisible()
  await page.reload()
  await page.locator('header .search').click()
  await page.getByRole('combobox', { name: 'Search Postie' }).fill('in:specs method:post createProduct')
  await page.locator('#popup-search').getByRole('option').filter({ hasText: 'Create a product' }).click()
  await expect(panel.locator('.specDetails')).toBeVisible()
  await button(panel, 'Clear filter').click()
  await expect(panel.locator('.specOperation')).toHaveCount(4)
  await choose(panel.getByLabel('Spec server'), 'https://sandbox.example.org/v2')

  await expect(panel.locator('.specExample pre').first()).not.toContainText('"id"')
  await expect(panel.locator('.specExample pre').last()).toContainText('"id": 42')
  await expect(button(page, 'Send')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Enter')
  await panel.screenshot({ path: 'test-results/spec-viewer.png' })
  await expect(panel.locator('.specStatus')).toHaveText(['201', '400'])
  await expect(panel.getByText('Invalid price')).toBeVisible()
  await choose(panel.getByLabel('Request content type'), 'text/csv')
  await choose(panel.getByLabel('Request example'), 'Large')
  await button(panel, 'Open request').click()
  await expect(page.getByLabel('Request URL')).toHaveValue('https://sandbox.example.org/v2/products')
  await page.locator('[data-tour-tab="Body"]').click()
  await expect(page.locator('.bodyeditor')).toContainText('Coffee,12')
  await button(page.locator('nav'), 'Specs').click()
  const dialog = page.getByRole('dialog')
  await button(panel, 'Save as collection').click()
  await button(dialog, 'Save').click()
  await expect(page.getByLabel('Actions for Catalog API')).toBeVisible()
  await button(page.locator('nav'), 'Specs').click()
  await button(panel, 'Save to collection').click()
  await choose(dialog.getByLabel('Save to'), 'Catalog API / Products')
  await dialog.getByLabel('Name', { exact: true }).fill('Save product from spec')
  await button(dialog, 'Save').click()
  await expect(page.getByLabel('Actions for Save product from spec')).toBeVisible()
  await button(page.locator('nav'), 'Specs').click()
  await panel.getByPlaceholder('Filter by path, tag or operation').fill('GET Orders')
  await expect(panel.locator('.specOperation')).toHaveCount(1)
  await expect(button(panel, 'Save filtered (1)')).toBeVisible()
  await button(panel, 'Save filtered (1)').click()
  await dialog.getByLabel('Name', { exact: true }).fill('Orders only')
  await button(dialog, 'Save').click()
  await expect(page.getByLabel('Actions for Orders only')).toBeVisible()
  await button(page.locator('nav'), 'Specs').click()
  await button(panel, 'Schemas').click()
  await panel.locator('summary').filter({ hasText: 'Product' }).click()
  await button(panel, 'Schema').click()
  await expect(panel.locator('.specFields')).toContainText('readOnly')
  await panel.getByText('Raw schema', { exact: true }).click()
  await expect(panel.locator('.specSchema pre')).toContainText('properties')
  await button(panel, 'Source').click()
  await expect(panel.locator('.specSource')).toContainText('# server documentation')
  await button(panel, 'Remove spec').click()
  await button(panel, 'Remove file').click()
  await expect(panel.getByRole('heading', { name: /Swagger Petstore/ })).toBeVisible()
  await button(page, 'Collections').click()
  await expect(page.getByLabel('Actions for Catalog API')).toBeVisible()
  expect(calls).toEqual([])
})

test('header import recognizes Swagger JSON and rejects invalid specs without fetching references', async ({
  page,
}) => {
  await button(page.locator('header'), 'Import').click()
  const input = page.getByPlaceholder('Or paste JSON here')
  await input.fill('{"openapi":"3.1.0"}')
  await button(page, 'Import JSON').click()
  await expect(page.getByRole('alert')).toContainText('info.title')
  const external: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('remote.invalid')) external.push(r.url())
  })
  await input.fill(
    JSON.stringify({
      swagger: '2.0',
      info: { title: 'Legacy service', version: '1' },
      paths: { '/pet': { get: { responses: { 200: { $ref: 'https://remote.invalid/pet' } } } } },
    }),
  )
  await button(page, 'Import JSON').click()
  await expect(page.getByText(/unresolved references/)).toBeVisible()
  await button(page, 'Remove spec').click()
  await button(page, 'Remove file').click()
  await expect(page.getByRole('heading', { name: /Swagger Petstore/ })).toBeVisible()
  expect(external).toEqual([])
})

test('generated collection variables and path parameters resolve when explicitly sent from the editor', async ({
  page,
}) => {
  await button(page, 'Specs').click()
  await button(page, 'Import spec').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('textarea').fill(
    JSON.stringify({
      openapi: '3.0.3',
      info: { title: 'Live sample', version: '1.0' },
      servers: [{ url: new URL(page.url()).origin + '/demo' }],
      paths: {
        '/products/{id}': {
          get: {
            summary: 'Lookup keyboard',
            parameters: [{ in: 'path', name: 'id', required: true, example: 2 }],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    }),
  )
  await button(dialog, 'Import spec').click()
  await button(page, 'Save as collection').click()
  await button(dialog, 'Save').click()
  await page.locator('.tree').filter({ hasText: 'Lookup keyboard' }).click()
  await expect(page.getByLabel('Request URL')).toHaveValue('{{LivesampleBaseUrl}}/products/:id')
  await button(page, 'Send').click()
  await expect(page.locator('.response .cm-content')).toContainText('Mechanical Keyboard')
  await button(page.locator('nav'), 'Specs').click()
  await button(page, 'Remove spec').click()
  await button(page, 'Remove file').click()
  await expect(page.getByRole('heading', { name: /Swagger Petstore/ })).toBeVisible()
})

test('default workspace includes the offline Swagger Petstore spec', async ({ page }) => {
  await tryPetstore(page)
})
