import { visibleBox } from '../e2e/bounds'
import { newConfiguration } from '../e2e/runner'
import { tryPetstore } from '../e2e/petstore'
import { expect, test } from '../e2e/test'
import { choose } from '../e2e/dropdown'

test('the Pages demo starts dark and resets temporary theme changes on reload', async ({ page }) => {
  await page.goto('./')
  const app = page.locator('.app')
  await expect(app).toHaveAttribute('data-theme', 'dark')
  await page.getByLabel('Toggle theme').click()
  await expect(app).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(app).toHaveAttribute('data-theme', 'dark')
})

test('the demo loads font previews locally and resets font changes on reload', async ({ page }) => {
  const fonts: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'font') fonts.push(request.url())
  })
  await page.goto('./')
  const app = page.locator('.app')
  await page.locator('footer [data-footer=fonts]').click()
  await page.getByRole('button', { name: 'IBM Plex Sans' }).click()
  await expect(app).toHaveCSS('font-family', /IBM Plex Sans/)
  await page.evaluate(() => document.fonts.ready)
  for (const name of [
    'ibm-plex-sans',
    'geist',
    'roboto',
    'geist-mono',
    'roboto-mono',
    'ibm-plex-mono',
    'cascadia-code',
  ]) {
    expect(
      fonts.some((url) => url.includes('/' + name + '-latin-')),
      name,
    ).toBe(true)
  }
  expect(fonts.every((url) => url.startsWith(new URL('assets/', page.url()).href))).toBe(true)
  await page.reload()
  await expect(app).toHaveCSS('font-family', /^Inter,/)
})

test('the public build is self-contained and cannot send traffic to an entered URL', async ({
  page,
  baseURL,
}) => {
  const unexpected: string[] = []
  page.on('request', (request) => {
    if (
      !request.url().startsWith(baseURL!) ||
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
  await page.locator('header .search').click()
  const search = page.locator('#popup-search')
  await expect(search.getByRole('button', { name: 'All workspaces' })).toHaveCount(0)
  await page.locator('header').getByRole('combobox').fill('in:responses "Mechanical Keyboard"')
  await search.getByRole('option').first().click()
  await expect(search).toHaveCount(0)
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
  await newConfiguration(page)
  const dialog = page.getByRole('region', { name: 'Collection Runner' })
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
  await dialog.getByRole('button', { name: 'Back', exact: true }).click()
  await page.locator('nav').getByRole('button', { name: 'Collections' }).click()
  await page.locator('.filetab').filter({ hasText: 'Get all products' }).click()
  await page.getByLabel('Request URL').fill('{{baseUrl}}/products?page=1&limit=2')
  await page.locator('nav').getByRole('button', { name: 'Runner', exact: true }).click()
  await dialog.getByRole('button', { name: 'Rerun', exact: true }).click()
  await expect(dialog.getByText('Recorded', { exact: true })).toBeVisible()
  await dialog.getByText('Run history', { exact: true }).click()
  await dialog.getByRole('button', { name: 'Changed', exact: true }).click()
  await expect(dialog.locator('.cm-merge-a')).toContainText('limit=10')
  await expect(dialog.locator('.cm-merge-b')).toContainText('limit=2')
  await page.reload()
  await newConfiguration(page)
  await expect(dialog.getByLabel('Saved configurations')).not.toHaveText('Sample run')
})

test('the tour highlights the visible controls on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 })
  await page.goto('./#tour')
  const tour = page.getByRole('dialog', { name: 'Postie tour' })
  await expect(page.locator('.response')).toContainText('Mechanical Keyboard')
  await tour.getByRole('button', { name: 'All steps' }).click()
  const count = await tour.locator('.tourList button').count()
  await tour.getByText('Resume').click()
  for (let n = 1; n <= count; n++) {
    await expect(tour).toContainText(n + ' / ' + count)
    await expect(page.locator('.tourRing')).toBeInViewport()
    await expect(tour).toBeInViewport({ ratio: 0.99 })
    await tour.getByRole('button', { name: n === count ? 'Finish' : 'Next' }).click()
  }
  await expect(tour).toHaveCount(0)
})

test('follow the guide from a blank tab through a saved environment variable', async ({ page }) => {
  await page.goto('./#tour')
  const card = page.locator('.tourCard')
  await card.getByText('Next').click()
  await card.getByRole('button', { name: 'Open a blank request' }).click()
  const url = page.getByLabel('Request URL')
  await expect(url).toHaveValue('')
  await card.getByText('Use sample URL').click()
  await expect(url).toHaveValue('{{postieOrigin}}/demo/products?limit=2')
  await expect(page.getByLabel('Value 1')).toHaveValue('2')
  await card.getByText('Next').click()
  const send = page.getByRole('button', { name: 'Send', exact: true })
  await send.click()
  const response = page.locator('.response .cm-content')
  await expect(response).toContainText('Mechanical Keyboard')
  await card.getByText('Next').click()
  await expect(card).toContainText('Reuse a response value')
  await card.getByText('Next').click()
  const save = page.locator('.crumbbar [data-tip="Save"]')
  await save.click()
  const form = page.getByRole('dialog', { name: 'Save request' })
  await form.getByLabel('Name').fill('Sample lookup')
  await form.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.crumbs strong')).toHaveText('Sample lookup')
  await card.getByText('Next').click()
  await expect(card).toContainText('Select an environment')
  await card.getByText('Next').click()
  await card.getByText('Edit Development').click()
  await expect(card).toContainText('pageSize')
  await page.getByLabel('Key 2').fill('pageSize')
  await page.getByLabel('Value 2').fill('1')
  await save.click()
  await expect(page.getByRole('status')).toContainText('Saved until')
  await card.getByText('Back to request').click()
  await expect(card).toContainText('Use a variable')
  await expect(page.locator('.crumbs strong')).toHaveText('Sample lookup')
  await url.fill('{{postieOrigin}}/demo/products?limit={{pageSize}}')
  await send.click()
  await expect(response).not.toContainText('Mechanical Keyboard')
  await expect(response).toContainText('Wireless Headphones')
})

test('the tour connects a sidebar row to its tab through pins, drafts, undo and redo', async ({
  page,
}) => {
  await page.goto('./#tour')
  const card = page.locator('.tourCard')
  const next = () => card.getByRole('button', { name: 'Next' }).click()
  const active = page.locator('.filetab.current')
  const row = page.locator('aside .tree.selected')
  const url = page.getByLabel('Request URL')
  async function paired(treeRow = row, anchor = active) {
    await expect(page.locator('.tourPeer')).toBeVisible()
    const tabBox = await visibleBox(anchor)
    const rowBox = await visibleBox(treeRow)
    const primary = await visibleBox(page.locator('.tourRing'))
    const peer = await visibleBox(page.locator('.tourPeer'))
    expect(primary.x).toBeCloseTo(tabBox.x - 4, 0)
    expect(peer.y).toBeCloseTo(rowBox.y - 4, 0)
    expect(await page.locator('.tourShade').evaluate((el) => getComputedStyle(el).clipPath)).toContain(
      'evenodd',
    )
  }
  await card.getByRole('button', { name: 'All steps' }).click()
  await card.getByText('Match a tab to its sidebar row').click()
  await paired()
  await page.getByLabel('Show tab for Create product').click()
  await expect(active).toContainText('Create product')
  await paired()
  await page.getByLabel('Show tab for Get all products').click()
  await next()
  await active.click({ button: 'right' })
  await page.getByRole('button', { name: 'Pin tab', exact: true }).click()
  await expect(card).toContainText('Pinned ·')
  await expect(row).toHaveAttribute('aria-description', 'Pinned tab')
  await paired()
  await next()
  await next()
  const before = await url.inputValue()
  await card.getByText('Try an unsaved URL edit').click()
  await expect(url).toHaveValue(before + '&tour=1')
  await expect(row.locator('.treeUnsaved')).toBeVisible()
  await expect(active.locator('.dirty')).toBeVisible()
  const folder = page.locator('.tree[data-tree-id="products"]')
  await folder.click()
  await expect(folder.locator('.treeUnsaved.inside')).toBeVisible()
  await paired(folder)
  await folder.click()
  await next()
  await expect(card).toContainText('Undo and redo across tabs')
  await page.getByLabel('Show tab for Create product').click()
  await expect(card.locator('.tourHistory')).toContainText('edit Get all products')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(active).toContainText('Get all products')
  await expect(url).toHaveValue(before)
  await expect(row.locator('.treeUnsaved')).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo', exact: true }).click()
  await expect(url).toHaveValue(before + '&tour=1')
  await paired(row, page.locator('.changeButtons'))
  await next()
  await page.getByLabel('Filter by tab status').click()
  await page.getByRole('checkbox', { name: 'Pinned', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Unsaved', exact: true }).check()
  await expect(page.locator('aside .treeTab')).toHaveCount(1)
  await expect(row).toHaveAttribute('aria-description', 'Pinned tab · Unsaved changes')
})

test('on a phone the guide keeps the tab, tree and history controls reachable', async ({ page }) => {
  await page.goto('./#tour')
  const card = page.locator('.tourCard')
  await card.getByRole('button', { name: 'All steps' }).click()
  await card.getByText('Match a tab to its sidebar row').click()
  await page.setViewportSize({ width: 390, height: 690 })
  const peer = page.locator('.tourPeer')
  await expect(peer).toBeInViewport({ ratio: 0.99 })
  await expect
    .poll(
      async () =>
        (await visibleBox(card)).y > (await visibleBox(peer)).y + (await visibleBox(peer)).height,
    )
    .toBe(true)
  await page.setViewportSize({ width: 390, height: 480 })
  const tree = page.locator('aside .treeview')
  await tree.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(peer).toBeHidden()
  await tree.evaluate((el) => (el.scrollTop = 0))
  await expect(peer).toBeVisible()
  await page.setViewportSize({ width: 1200, height: 780 })
  await page.getByLabel('Show tab for Get all orders').click()
  await page.setViewportSize({ width: 390, height: 690 })
  await expect
    .poll(async () => {
      const box = await visibleBox(card)
      return box.y + box.height < (await visibleBox(peer)).y
    })
    .toBe(true)
  await card.getByRole('button', { name: 'All steps' }).click()
  await card.getByText('Undo and redo across tabs').click()
  await expect(page.locator('.changeButtons')).toBeInViewport({ ratio: 0.99 })
  await card.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Filter by tab status').click()
  await page.getByRole('checkbox', { name: 'Unsaved', exact: true }).check()
  await expect(page.locator('.changeButtons')).toBeHidden()
})

test('Specs demo reviews sample operations and prepares a request without a network call', async ({
  page,
  baseURL,
}) => {
  const unexpected: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) || r.method() !== 'GET') unexpected.push(r.url())
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Specs', exact: true }).click()
  await page
    .locator('aside')
    .getByRole('button', { name: /Storefront API/ })
    .click()
  await page.locator('.specOperation').filter({ hasText: 'Get product by ID' }).click()
  await expect(page.locator('.specDetails')).toContainText('Product details')
  await page.getByRole('button', { name: 'Open request', exact: true }).click()
  await expect(page.getByLabel('Request URL')).toHaveValue('https://postie.invalid/demo/products/:id')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toContainText('Wireless Headphones')
  await expect(page.locator('.response .cm-content')).not.toContainText('Mechanical Keyboard')
  expect(unexpected).toEqual([])
})

test('Petstore runs in the Pages demo without contacting another server', async ({ page, baseURL }) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (!r.url().startsWith(baseURL!) || r.method() !== 'GET') requests.push(r.url())
  })
  await page.goto('./')
  await tryPetstore(page)
  expect(requests).toEqual([])
})

test('Help includes local visuals and CLI docs under the Pages base path', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Help & documentation' }).click()
  await page.getByRole('button', { name: 'Send your first request' }).click()
  const picture = page.locator('.helpArticle img').first()
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await expect(picture).toHaveAttribute('src', /assets\//)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Use the Postie CLI' }).click()
  await expect(page.locator('.helpTerminal')).toContainText('Slowest requests')
})
