import { expect, test } from '@playwright/test'

const row = (page, name) => page.locator('.tree').filter({ has: page.getByText(name, { exact: true }) })
const children = (page, name) =>
  row(page, name).locator('..').locator(':scope > .branch > .treeItem > .tree > span')

async function hoverDrag(page, from, to) {
  const source = await row(page, from).boundingBox()
  const target = await row(page, to).boundingBox()
  await page.mouse.move(source.x + 105, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(target.x + 105, target.y + target.height / 2, { steps: 10 })
}

// The suite shares a temporary server. Restore the sample tree after each move test.
let initial
test.beforeEach(async ({ page }) => {
  const loaded = page.waitForResponse('**/api/load')
  await page.goto('/')
  initial = await (await loaded).json()
  await expect(row(page, 'Products')).toBeVisible()
})

test.afterEach(async ({ page, baseURL }) => {
  const headers = { origin: baseURL, 'sec-fetch-site': 'same-origin', 'x-postie': 'local' }
  const current = await (await page.request.post('/api/load', { headers })).json()
  if (current.revision === initial.revision) return
  const saved = await page.request.post('/api/save', {
    headers,
    data: { ...initial, revision: current.revision },
  })
  expect(saved.ok()).toBeTruthy()
})

test('move an edited request, nest its folder in another collection and reload', async ({ page }) => {
  const url = page.getByLabel('Request URL')
  const original = await url.inputValue()
  await url.fill('{{baseUrl}}/unsaved')
  await row(page, 'Get all products').dragTo(row(page, 'Orders'))
  await expect(children(page, 'Orders').last()).toHaveText('Get all products')
  await hoverDrag(page, 'Orders', 'Authentication')
  await expect(page.locator('.treeDragPreview')).toContainText('Move into Authentication')
  await expect(row(page, 'Log in')).toBeVisible()
  await page.screenshot({
    path: 'test-results/tree-drag.png',
    clip: { x: 0, y: 0, width: 540, height: 795 },
  })
  await page.mouse.up()
  await expect(children(page, 'Authentication')).toHaveText(['Log in', 'Get profile', 'Orders'])
  await expect(children(page, 'Orders').last()).toHaveText('Get all products')
  await expect(row(page, 'Get all products').locator('.treeUnsaved')).toBeVisible()
  await expect(url).toHaveValue('{{baseUrl}}/unsaved')
  await page.reload()
  await expect(children(page, 'Orders').last()).toHaveText('Get all products')
  await expect(children(page, 'Authentication').last()).toHaveText('Orders')
  await expect(url).toHaveValue(original)
})

test('reorder requests and collections and insert a folder at a specific edge', async ({ page }) => {
  await row(page, 'Get all products').dragTo(row(page, 'Create product'))
  await expect(children(page, 'Products').nth(2)).toHaveText('Get all products')
  await row(page, 'Customers').dragTo(row(page, 'Products'), { targetPosition: { x: 90, y: 2 } })
  await expect(children(page, 'Storefront API')).toHaveText(['Customers', 'Products', 'Orders'])
  await row(page, 'Payments API').dragTo(row(page, 'Storefront API'))
  const first = page.locator('.tree.top > span').first()
  await expect(first).toHaveText('Payments API')
  await page.reload()
  await expect(first).toHaveText('Payments API')
  await expect(children(page, 'Products').nth(2)).toHaveText('Get all products')
  await expect(children(page, 'Storefront API')).toHaveText(['Customers', 'Products', 'Orders'])
})

test('reject cycles and cancel a drag without leaving hover-expanded branches open', async ({
  page,
}) => {
  let saves = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/save')) saves++
  })
  await row(page, 'Products').dragTo(row(page, 'Get product by ID'))
  await hoverDrag(page, 'Products', 'Customers')
  await expect(row(page, 'Get all customers')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.treeDragPreview')).toBeHidden()
  await expect(row(page, 'Get all customers')).toBeHidden()
  await expect(children(page, 'Storefront API')).toHaveText(['Products', 'Orders', 'Customers'])
  expect(saves).toBe(0)
})

test('nest a folder, then hover through its collapsed parent to move a request', async ({ page }) => {
  await row(page, 'Customers').dragTo(row(page, 'Orders'))
  await expect(children(page, 'Orders').last()).toHaveText('Customers')
  await row(page, 'Orders').click()
  await expect(row(page, 'Customers')).toBeHidden()
  await hoverDrag(page, 'Get product by ID', 'Orders')
  await expect(row(page, 'Customers')).toBeVisible()
  const folder = await row(page, 'Customers').boundingBox()
  await page.mouse.move(folder.x + 100, folder.y + folder.height / 2)
  await page.mouse.up()
  await expect(children(page, 'Customers').last()).toHaveText('Get product by ID')
  await expect(children(page, 'Customers').first()).toHaveText('Get all customers')
})

test('scroll at the edge of the sidebar and cancel by releasing outside', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 475 })
  const tree = page.locator('.treeview')
  const rect = await tree.boundingBox()
  await hoverDrag(page, 'Products', 'Create product')
  await page.mouse.move(rect.x + 105, rect.y + rect.height - 6)
  await expect.poll(() => tree.evaluate((el) => el.scrollTop)).toBeGreaterThan(60)
  await page.mouse.move(rect.x + rect.width + 80, rect.y + 10)
  await page.mouse.up()
  await expect(page.locator('.treeDragPreview')).toBeHidden()
  await expect(children(page, 'Storefront API')).toHaveText(['Products', 'Orders', 'Customers'])
})
