import { expect, test } from '@playwright/test'

const button = (page, name) => page.locator('header').getByRole('button', { name, exact: true })
const undo = (page) => button(page, 'Undo')
const redo = (page) => button(page, 'Redo')
const url = (page) => page.getByLabel('Request URL')
const row = (page, name) => page.locator('.tree').filter({ has: page.getByText(name, { exact: true }) })
const tab = (page, name) => page.locator('.filetab').filter({ hasText: name })
const product = 'Get all products'
const create = 'Create product'
const changed = '{{baseUrl}}/products?draft=1'

let initial
async function api(page, action, data) {
  const headers = {
    origin: new URL(page.url()).origin,
    'x-postie': 'local',
    'sec-fetch-site': 'same-origin',
  }
  const response = await page.request.post('/api/' + action, { headers, data })
  expect(response.ok()).toBeTruthy()
  return response.json()
}
test.beforeEach(async ({ page }) => {
  const loaded = page.waitForResponse('**/api/load')
  await page.goto('/')
  initial = await (await loaded).json()
  await expect(url(page)).toBeVisible()
})
test.afterEach(async ({ page }) => {
  const current = await api(page, 'load')
  if (current.revision !== initial.revision)
    await api(page, 'save', { ...initial, revision: current.revision })
})

test('undo groups typing, crosses requests, and clears redo on a new edit without saving drafts', async ({
  page,
}) => {
  const original = await url(page).inputValue()
  let saves = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/save')) saves++
  })
  await expect(undo(page)).toBeDisabled()
  await expect(redo(page)).toBeDisabled()
  await url(page).fill(changed)
  await tab(page, create).click()
  const second = await url(page).inputValue()
  await url(page).press('End')
  await url(page).pressSequentially('abcdef')
  await expect(undo(page)).toHaveAccessibleDescription(/Create product/)
  await undo(page).click()
  await expect(url(page)).toHaveValue(second)
  await expect(tab(page, create).locator('.dirty')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(url(page)).toHaveValue(original)
  await expect(undo(page)).toBeDisabled()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(url(page)).toHaveValue(changed)
  await page.keyboard.press('Control+y')
  await expect(url(page)).toHaveValue(second + 'abcdef')
  await undo(page).click()
  await url(page).fill('{{baseUrl}}/replacement')
  await expect(redo(page)).toBeDisabled()
  expect(saves).toBe(0)
})

test('saved edits undo on disk and redo without rewriting an unrelated draft', async ({ page }) => {
  const original = await url(page).inputValue()
  const saved = async () =>
    (await api(page, 'load')).collections.find((c) => c.id === 'store').item[0].item[0].request.url
  await tab(page, create).click()
  await url(page).fill('{{baseUrl}}/unsaved')
  await tab(page, product).click()
  await url(page).fill(changed)
  await url(page).press('ControlOrMeta+s')
  await expect(undo(page)).toHaveAccessibleDescription(/save Get all products/)
  expect(await saved()).toBe(changed)
  await undo(page).click()
  await expect(url(page)).toHaveValue(original)
  expect(await saved()).toBe(original)
  await expect(tab(page, create).locator('.dirty')).toBeVisible()
  await redo(page).click()
  await expect(url(page)).toHaveValue(changed)
  expect(await saved()).toBe(changed)
  await expect(tab(page, product).locator('.dirty')).toHaveCount(0)
  await tab(page, create).click()
  await expect(url(page)).toHaveValue('{{baseUrl}}/unsaved')
})

test('CodeMirror changes undo once, stay clean, and redo from the header', async ({ page }) => {
  await tab(page, create).click()
  await page.locator('.request').getByText('Body', { exact: true }).click()
  const body = page.locator('.bodyeditor .cm-content')
  await body.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"q":42}')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(body).toContainText('Travel Pouch')
  await expect(undo(page)).toBeDisabled()
  await expect(tab(page, create).locator('.dirty')).toHaveCount(0)
  await redo(page).click()
  await expect(body).toHaveText('{"q":42}')
  await expect(redo(page)).toBeDisabled()
  await undo(page).click()
  await expect(body).toContainText('Travel Pouch')
})

test('undo and redo collection conversion and deletion, including open drafts', async ({ page }) => {
  await url(page).fill(changed)
  const store = row(page, 'Storefront API')
  await store.dragTo(row(page, 'Authentication'))
  await expect(store).not.toHaveClass(/top/)
  await undo(page).click()
  await expect(store).toHaveClass(/top/)
  await redo(page).click()
  await expect(store).not.toHaveClass(/top/)
  await store.click({ button: 'right' })
  await page.locator('.treeMenu').getByText('Delete').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(store).toHaveCount(0)
  await undo(page).click()
  await expect(store).toBeVisible()
  await expect(url(page)).toHaveValue(changed)
  await expect(tab(page, product).locator('.dirty')).toBeVisible()
  await redo(page).click()
  await expect(store).toHaveCount(0)
  await expect(tab(page, product)).toHaveCount(0)
})

test('undo of a saved change refuses external writes without consuming history', async ({ page }) => {
  await url(page).fill(changed)
  await url(page).press('ControlOrMeta+s')
  await expect(undo(page)).toHaveAccessibleDescription(/save Get all products/)
  const current = await api(page, 'load')
  current.collections.find((c) => c.id === 'auth').name = 'Changed elsewhere'
  await api(page, 'save', current)
  await undo(page).click()
  await expect(page.locator('.toast')).toContainText('changed on disk')
  await expect(undo(page)).toBeEnabled()
  await expect(redo(page)).toBeDisabled()
  await expect(url(page)).toHaveValue(changed)
  expect((await api(page, 'load')).collections.find((c) => c.id === 'auth').name).toBe(
    'Changed elsewhere',
  )
})

test('discard a draft, restore it with Undo, and repeat the discard with Redo', async ({ page }) => {
  await url(page).fill(changed)
  await tab(page, product)
    .getByLabel('Close ' + product)
    .click()
  await page.getByRole('dialog').getByText('Discard', { exact: true }).click()
  await expect(tab(page, product)).toHaveCount(0)
  await undo(page).click()
  await expect(tab(page, product).locator('.dirty')).toBeVisible()
  await expect(url(page)).toHaveValue(changed)
  await redo(page).click()
  await expect(tab(page, product)).toHaveCount(0)
  await undo(page).click()
  await undo(page).click()
  await expect(tab(page, product).locator('.dirty')).toHaveCount(0)
})

test('undo and redo script variable updates without resending the request', async ({ page }) => {
  let sends = 0
  page.on('request', (r) => {
    if (r.url().endsWith('/api/run')) sends++
  })
  await page.locator('.reqTabs').getByText('Scripts').click()
  const scripts = page.locator('.scripts .cm-content')
  await scripts.click()
  await page.keyboard.insertText('pm.environment.set("historyTest", "example")')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(undo(page)).toHaveAccessibleDescription(/update variables/)
  const saved = async () =>
    (await api(page, 'load')).environments
      .find((n) => n.id === 'development')
      .values.some((r) => r.key === 'historyTest')
  expect(await saved()).toBe(true)
  await undo(page).click()
  await expect(redo(page)).toBeEnabled()
  expect(await saved()).toBe(false)
  await expect(scripts).toContainText('historyTest')
  await redo(page).click()
  await expect(undo(page)).toBeEnabled()
  expect(await saved()).toBe(true)
  expect(sends).toBe(1)
})

test('header history tools name the change and leave search undo local', async ({ page }) => {
  await url(page).fill(changed)
  await undo(page).hover()
  await expect(page.getByRole('tooltip')).toContainText('Undo edit Get all products')
  await page.screenshot({
    path: 'test-results/undo-header.png',
    clip: { x: 0, y: 0, width: 840, height: 128 },
  })
  const filter = page.getByPlaceholder('Filter', { exact: true })
  await filter.fill('Product')
  await filter.press('ControlOrMeta+z')
  await expect(url(page)).toHaveValue(changed)
  await expect(undo(page)).toBeEnabled()
})

test('Beautify skips unchanged JSON and clears a draft when formatting restores the saved text', async ({
  page,
}) => {
  await tab(page, create).click()
  await page.locator('.request').getByText('Body', { exact: true }).click()
  const format = page.getByRole('button', { name: 'Beautify' })
  const dirty = tab(page, create).locator('.dirty')
  const marker = row(page, create).locator('.treeUnsaved')
  await format.click()
  await expect(dirty).toHaveCount(0)
  await expect(undo(page)).toBeDisabled()
  const body = page.locator('.bodyeditor .cm-content')
  await body.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"name":"Travel Pouch","price":24.99}')
  await expect(dirty).toBeVisible()
  await format.click()
  await expect(dirty).toHaveCount(0)
  await expect(marker).toHaveCount(0)
  await undo(page).click()
  await expect(dirty).toBeVisible()
  await expect(marker).toBeVisible()
  await redo(page).click()
  await expect(dirty).toHaveCount(0)
  await tab(page, create)
    .getByLabel('Close ' + create)
    .click()
  await expect(tab(page, create)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('reversing header toggles keeps other edits and clears only the last difference', async ({
  page,
}) => {
  await tab(page, create).click()
  await page
    .locator('.request')
    .getByRole('button', { name: /^Headers/ })
    .click()
  const header = page.getByLabel('Enable Accept', { exact: true })
  const generated = page.getByLabel('Enable automatic Content-Type')
  const dirty = tab(page, create).locator('.dirty')
  await header.uncheck()
  await generated.uncheck()
  await header.check()
  await expect(dirty).toBeVisible()
  await generated.check()
  await expect(dirty).toHaveCount(0)
  const original = await url(page).inputValue()
  await url(page).fill(changed)
  await generated.uncheck()
  await generated.check()
  await expect(dirty).toBeVisible()
  await url(page).fill(original)
  await expect(dirty).toHaveCount(0)
})

test('returning to the original URL restores query descriptions and the clean tab', async ({ page }) => {
  const original = await url(page).inputValue()
  await url(page).fill(changed)
  await url(page).fill(original)
  await expect(page.getByLabel('Description 1')).toHaveValue('Page number')
  await expect(tab(page, product).locator('.dirty')).toHaveCount(0)
})

test('an edit during save is compared against the newly saved version', async ({ page }) => {
  const original = await url(page).inputValue()
  const dirty = tab(page, product).locator('.dirty')
  const gate = Promise.withResolvers()
  await page.route(
    '**/api/save',
    async (route) => {
      await gate.promise
      await route.continue()
    },
    { times: 1 },
  )
  await url(page).fill(changed)
  const write = page.waitForRequest('**/api/save')
  await url(page).press('ControlOrMeta+s')
  await write
  await url(page).fill(original)
  gate.resolve()
  await expect(page.getByText('Saved to local files')).toBeVisible()
  await expect(url(page)).toHaveValue(original)
  await expect(dirty).toBeVisible()
  await url(page).fill(changed)
  await expect(dirty).toHaveCount(0)
})
