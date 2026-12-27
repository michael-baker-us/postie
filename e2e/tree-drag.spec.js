import { choose } from './dropdown'
import { expect, test } from './test'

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
  await row(page, 'Payments API').dragTo(row(page, 'Storefront API'), {
    targetPosition: { x: 85, y: 2 },
  })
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

test('a collection becomes a folder in the runner and export, then converts back at the root', async ({
  page,
  baseURL,
}) => {
  const store = row(page, 'Storefront API')
  const payments = row(page, 'Payments API')
  const auth = row(page, 'Authentication')
  await hoverDrag(page, 'Payments API', 'Authentication')
  await expect(page.locator('.treeDragPreview')).toContainText('Convert to folder')
  await page.mouse.up()
  await expect(children(page, 'Authentication').last()).toHaveText('Payments API')
  await auth.dragTo(store)
  await expect(children(page, 'Storefront API').last()).toHaveText('Authentication')
  await payments.click()
  await expect(children(page, 'Payments API')).toHaveText(['List payments', 'Get payment'])
  await page.reload()
  await expect(children(page, 'Authentication').last()).toHaveText('Payments API')
  await expect(payments.locator('.lucide-folder-open')).toBeVisible()
  await expect(page.locator('.tree.top')).toHaveCount(initial.collections.length - 2)
  await hoverDrag(page, 'Storefront API', 'Payments API')
  await expect(page.locator('.treeDragPreview')).toContainText('Can’t drop here')
  await page.mouse.up()
  const headers = { origin: baseURL, 'sec-fetch-site': 'same-origin', 'x-postie': 'local' }
  const data = await (await page.request.post('/api/load', { headers })).json()
  const exported = await (
    await page.request.post('/api/export', { headers, data: { id: 'store', revision: data.revision } })
  ).json()
  const nested = exported.data.item.at(-1).item.at(-1)
  expect(nested.id).toBe('payments')
  expect(nested.item.map((n) => n.name)).toEqual(['List payments', 'Get payment'])
  await page.getByText('Runner', { exact: true }).click()
  await choose(page.getByRole('combobox', { name: 'Collection', exact: true }), 'Storefront API')
  await choose(
    page.getByRole('combobox', { name: 'Folder', exact: true }),
    'Authentication / Payments API',
  )
  await expect(
    page
      .getByRole('region', { name: 'Collection Runner' })
      .getByRole('checkbox', { name: 'GET List payments' }),
  ).toBeChecked()
  await page.keyboard.press('Escape')
  await hoverDrag(page, 'Payments API', 'Products')
  const zone = page.locator('.rootDrop')
  await expect(zone).toBeVisible()
  const rect = await zone.boundingBox()
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
  await expect(zone).toHaveAttribute('data-active', 'true')
  await page.screenshot({
    path: 'test-results/make-collection.png',
    clip: { x: 0, y: 0, width: 640, height: 835 },
  })
  await page.mouse.up()
  await expect(payments).toHaveClass(/top/)
  await expect(payments.locator('.lucide-box')).toBeVisible()
  await auth.dragTo(store, { targetPosition: { x: 100, y: 2 } })
  await expect(auth).toHaveClass(/top/)
  await page.reload()
  await expect(page.locator('.tree.top > span').first()).toHaveText('Authentication')
  await expect(children(page, 'Payments API')).toHaveText(['List payments', 'Get payment'])
  await expect(page.locator('.tree.top')).toHaveCount(initial.collections.length)
})

test('drop near the edge of a folder label to nest, then use Move to for another level', async ({
  page,
}) => {
  await row(page, 'Products').dragTo(row(page, 'Orders'), { targetPosition: { x: 65, y: 6 } })
  await expect(children(page, 'Orders').last()).toHaveText('Products')
  await row(page, 'Orders').click({ button: 'right' })
  await page.getByText('Move to…', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox').click()
  await expect(dialog.getByRole('option', { name: /Products/ })).toHaveCount(0)
  await dialog.getByRole('option', { name: 'Storefront API / Customers', exact: true }).click()
  await dialog.getByText('Save', { exact: true }).click()
  await expect(children(page, 'Customers').last()).toHaveText('Orders')
  await page.reload()
  await expect(children(page, 'Orders').last()).toHaveText('Products')
  await expect(children(page, 'Customers').last()).toHaveText('Orders')
  await expect(children(page, 'Products').first()).toHaveText('Get all products')
})

test('convert a folder and collection in both directions from Move to', async ({ page }) => {
  const orders = row(page, 'Orders')
  const dialog = page.getByRole('dialog')
  async function moveTo(label) {
    await orders.click({ button: 'right' })
    await page.getByText('Move to…', { exact: true }).click()
    await choose(dialog.getByRole('combobox'), label)
    await dialog.getByText('Save', { exact: true }).click()
    await expect(dialog).toBeHidden()
  }
  await moveTo('Top level')
  await expect(orders).toHaveClass(/top/)
  await moveTo('Storefront API / Customers')
  await expect(children(page, 'Customers').last()).toHaveText('Orders')
  await orders.dragTo(row(page, 'Authentication'))
  await expect(children(page, 'Authentication').last()).toHaveText('Orders')
  await expect(children(page, 'Orders').first()).toHaveText('Get all orders')
  await row(page, 'Get all orders').click({ button: 'right' })
  await page.getByText('Move to…', { exact: true }).click()
  await dialog.getByRole('combobox').click()
  await expect(dialog.getByRole('option', { name: 'Top level' })).toHaveCount(0)
})

test('open editor follows a collection into a folder and back via empty tree space', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1420, height: 1240 })
  const auth = row(page, 'Authentication')
  await auth.press('Enter')
  const tab = page.locator('.filetab').filter({ hasText: 'Authentication' })
  const variables = page.locator('.reqTabs').getByText('Variables')
  await expect(variables).toBeVisible()
  await expect(tab.locator('.lucide-box')).toBeVisible()
  await auth.dragTo(row(page, 'Orders'))
  await expect(children(page, 'Orders').last()).toHaveText('Authentication')
  await expect(variables).toBeHidden()
  await expect(tab.locator('.lucide-folder')).toBeVisible()
  await expect(page.locator('.crumbbar > .lucide-folder')).toBeVisible()
  await hoverDrag(page, 'Authentication', 'Customers')
  const tree = await page.locator('.treeview').boundingBox()
  await page.mouse.move(tree.x + 90, tree.y + tree.height - 35)
  await expect(page.locator('.treeDragPreview')).toContainText('Make top-level collection')
  await page.mouse.up()
  await expect(auth).toHaveClass(/top/)
  await expect(tab.locator('.lucide-box')).toBeVisible()
  await expect(variables).toBeVisible()
  await expect(page.locator('.crumbbar > .lucide-box')).toBeVisible()
})
