import type { Page } from '@playwright/test'
import { expect, test } from './test'
import { choose } from './dropdown'
import { newConfiguration } from './runner'

async function flatCollection(page: Page, baseURL: string | undefined, count: number, script?: string) {
  await page.route('**/api/load', async (route) => {
    const response = await route.fetch({
      headers: { ...route.request().headers(), origin: baseURL!, 'sec-fetch-site': 'same-origin' },
    })
    const ws = await response.json()
    ws.example = false
    ws.collections = [
      {
        name: 'Flat',
        id: 'flat',
        event: script && [{ listen: 'test', script: { type: 'text/javascript', exec: [script] } }],
        item: Array.from({ length: count }, (_, i) => ({
          id: 'large-' + i,
          name: 'Endpoint ' + i,
          request: { method: 'GET', url: '{{postieOrigin}}/demo/products?item=' + i, header: [] },
        })),
      },
    ]
    await route.fulfill({ json: ws })
  })
  await page.goto('/')
}

test('large flat collections keep the last request reachable after filtering, resizing and reordering', async ({
  page,
  baseURL,
}) => {
  await flatCollection(page, baseURL, 1500)
  const filter = page.locator('aside .filter input')
  await filter.fill('Endpoint')
  const first = page.locator('.tree[data-tree-id="large-0"]')
  const last = page.locator('.tree[data-tree-id="large-1499"]')
  await expect(first).toBeInViewport()
  await expect(last).toHaveCount(0)
  const end = async (selector: string) =>
    page.locator(selector).evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
  await end('.treeview')
  await expect(last).toBeInViewport()
  await expect(first).toHaveCount(0)
  await last.click()
  await expect(page.locator('.filetab.current')).toContainText('Endpoint 1499')
  const size = page.locator('footer').getByRole('button', { name: /App size/ })
  await size.click()
  await end('.treeview')
  await expect(last).toBeInViewport()
  await filter.fill('Endpoint 0')
  await expect(first).toBeInViewport()
  await filter.fill('')
  await newConfiguration(page)
  await choose(page.getByRole('combobox', { name: 'Collection', exact: true }), 'Flat')
  const box = page.getByLabel('GET Endpoint 1499', { exact: true })
  await expect(box).toHaveCount(0)
  await size.click()
  await end('.sequence .scroll')
  await expect(box).toBeInViewport()
  await box.press('Alt+ArrowUp')
  await expect(page.locator('.runRow[data-tree-id="large-1499"] .runCount')).toHaveText('1499')
  await box.uncheck()
  await expect(page.locator('.runOrderHead .runCount')).toHaveText('1499 / 1500')
  await page.getByRole('button', { name: 'Reset order' }).click()
  await expect(box).not.toBeChecked()
  await page.locator('.sequence .scroll').evaluate((el) => {
    el.scrollTop = 0
  })
  await expect(page.getByLabel('GET Endpoint 0', { exact: true })).toBeInViewport()
  await expect(box).toHaveCount(0)
  await page.getByRole('button', { name: 'Close New configuration', exact: true }).click()
  await expect(page.locator('.sequence')).toHaveCount(0)
  await page.locator('nav').getByRole('button', { name: 'Collections' }).click()
  await expect(page.locator('.filetab.current')).toContainText('Endpoint 1499')
})

test('a long run keeps every result, filter and log link accessible across pages', async ({
  page,
  baseURL,
}) => {
  await flatCollection(
    page,
    baseURL,
    205,
    `
    if (pm.info.requestName === 'Endpoint 204') {
      console.log('Log from the last request')
      pm.test('Last assertion',()=>pm.expect(false).to.be.true)
    }
  `,
  )
  await newConfiguration(page)
  await choose(page.getByRole('combobox', { name: 'Collection', exact: true }), 'Flat')
  await page.getByRole('button', { name: 'Run Flat' }).click()
  await expect(page.getByText('Run complete', { exact: true })).toBeVisible({ timeout: 20000 })
  const pages = page.getByRole('group', { name: 'Result pages' })
  const rows = page.locator('.runItem')
  await expect(pages).toContainText('1–100 of 205')
  await expect(rows).toHaveCount(100)
  for (const [name, range] of [
    ['Next', '101–200'],
    ['Previous', '1–100'],
    ['Last', '201–205'],
    ['First', '1–100'],
  ]) {
    await pages.getByRole('button', { name: name + ' page' }).click()
    await expect(pages).toContainText(range)
  }
  await page.locator('.runFilters').getByText('Failed').click()
  await expect(rows).toHaveCount(1)
  await expect(pages).toBeHidden()
  await expect(rows).toContainText('Endpoint 204')
  await page.locator('.runFilters').getByText('Console log').click()
  await expect(page.locator('.runReview pre')).toHaveText(/Log from the last request/)
  await rows.click()
  await expect(pages).toContainText('201–205 of 205')
  await expect(rows).toHaveCount(5)
  await expect(rows.last()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.runInspector .runTitle')).toContainText('Endpoint 204')
})
