import type { Page } from '@playwright/test'
import { test, expect } from './test'
import { newConfiguration } from './runner'
import { groupTab, tabAction as namedTabAction, groupAction } from './tabs'

const section = (page: Page, name: string) =>
  page.locator('nav').getByRole('button', { name, exact: true })
const current = (page: Page) => page.locator('.filetab.current')
async function badge(page: Page, name: string, count: number) {
  const button = section(page, name)
  await expect(button).toHaveAccessibleDescription(count + (count === 1 ? ' open tab' : ' open tabs'))
  if (count) await expect(button).toHaveAttribute('data-tab-count', String(count))
  else await expect(button).not.toHaveAttribute('data-tab-count', /.+/)
}
async function tabAction(page: Page, name: string) {
  await current(page).click({ button: 'right' })
  await page
    .getByRole('dialog', { name: 'Tab options' })
    .getByRole('button', { name, exact: true })
    .click()
}

test('saved tabs, pins, previews and close all are scoped to the rail section', async ({ page }) => {
  await page.goto('/')
  await badge(page, 'Collections', 3)
  await badge(page, 'Environments', 0)
  await tabAction(page, 'Pin tab')
  await page.locator('.tree').getByText('Get product by ID', { exact: true }).click()
  await badge(page, 'Collections', 4)
  await expect(current(page)).toHaveClass(/previewTab/)
  await section(page, 'Environments').click()
  await expect(page.locator('.filetab')).toHaveCount(0)
  await page.locator('.tree').getByText('Development').click()
  await tabAction(page, 'Pin tab')
  await badge(page, 'Environments', 1)
  await page.reload()
  await expect(current(page)).toHaveClass(/pinned/)
  await expect(current(page)).toContainText('Development')
  await expect(page.locator('.filetab')).toHaveCount(1)
  await section(page, 'Collections').click()
  await expect(current(page)).toContainText('Get product by ID')
  await expect(page.locator('.pinned.filetab')).toContainText('Get all products')
  await page.locator('.tree').getByText('Update product', { exact: true }).click()
  await badge(page, 'Collections', 4)
  await page.locator('[data-footer="grouping"]').click()
  await expect(page.locator('.tabGroup')).toHaveCount(2)
  await badge(page, 'Collections', 4)
  await section(page, 'Environments').click()
  await tabAction(page, 'Close all tabs')
  await page.getByRole('dialog').getByRole('button', { name: 'Close all tabs' }).click()
  await badge(page, 'Environments', 0)
  await expect(section(page, 'Environments')).toHaveAttribute('aria-current', 'true')
  await section(page, 'Collections').click()
  await expect(page.locator('.tabGroup')).toHaveCount(2)
  await badge(page, 'Collections', 4)
})

test('history reopens a distinct snapshot and keeps edits separate from Collections', async ({
  page,
}) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  const sent = await url.inputValue()
  const response = page.waitForResponse('**/api/run')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await (await response).finished()
  await expect(page.locator('.response')).toContainText('200 OK')
  await url.fill('{{baseUrl}}/collection-draft')
  await section(page, 'History').click()
  await badge(page, 'History', 0)
  const row = page.locator('aside .history').first()
  await row.click()
  await expect(url).toHaveValue(sent)
  await expect(page.locator('.response')).toContainText('200 OK')
  await url.fill('{{baseUrl}}/history-draft')
  await row.click()
  await badge(page, 'History', 1)
  await expect(url).toHaveValue('{{baseUrl}}/history-draft')
  await section(page, 'Collections').click()
  await expect(url).toHaveValue('{{baseUrl}}/collection-draft')
  await badge(page, 'Collections', 3)
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(section(page, 'History')).toHaveAttribute('aria-current', 'true')
  await expect(url).toHaveValue(sent)
  await tabAction(page, 'Close all tabs')
  await badge(page, 'History', 0)
  await expect(section(page, 'History')).toHaveAttribute('aria-current', 'true')
  await section(page, 'Collections').click()
  await expect(url).toHaveValue('{{baseUrl}}/collection-draft')
})

test('Runner and Specs retain their own tabs without creating one just by browsing', async ({
  page,
}) => {
  await page.goto('/')
  await section(page, 'Runner').click()
  await badge(page, 'Runner', 0)
  await newConfiguration(page)
  await page.getByLabel('Iterations', { exact: true }).fill('7')
  await badge(page, 'Runner', 1)
  await section(page, 'Specs').click()
  await badge(page, 'Specs', 0)
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  await badge(page, 'Specs', 1)
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(1)
  await section(page, 'Runner').click()
  await expect(page.getByLabel('Iterations', { exact: true })).toHaveValue('7')
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(1)
  await section(page, 'Collections').click()
  await page.reload()
  await badge(page, 'Specs', 1)
  await badge(page, 'Runner', 1)
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(0)
  await section(page, 'Specs').click()
  await page.locator('.filetab [aria-label^="Close Swagger Petstore"]').click()
  await badge(page, 'Specs', 0)
  await badge(page, 'Runner', 1)
  await badge(page, 'Collections', 3)
})

test('a mixed group from an older session is separated without losing tabs', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'postie.tabs',
      JSON.stringify({
        pinned: [],
        tabs: [
          {
            id: 'group',
            name: 'Shared',
            color: 'Blue',
            collapsed: false,
            tabs: ['development', 'list-orders'],
          },
          'list-products',
        ],
      }),
    )
    localStorage.setItem('postie.active', JSON.stringify('development'))
    localStorage.setItem('postie.sidebarSection', JSON.stringify('Environments'))
  })
  await page.goto('/')
  await expect(current(page)).toContainText('Development')
  await badge(page, 'Environments', 1)
  await badge(page, 'Collections', 2)
  await tabAction(page, 'Close all tabs')
  await section(page, 'Collections').click()
  await expect(page.locator('.tabGroup')).toContainText('Shared')
  await expect(page.locator('.filetab')).toHaveCount(2)
  await expect(page.locator('.filetab').filter({ hasText: 'Development' })).toHaveCount(0)
})

test('each send can be opened separately and keeps its own response while open', async ({ page }) => {
  await page.goto('/')
  await page.locator('footer [data-footer="preview"]').click()
  const url = page.getByLabel('Request URL')
  async function send(path: string, text: string) {
    await url.fill('{{postieOrigin}}/demo/' + path)
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.locator('.response')).toContainText(text)
    await section(page, 'History').click()
    await page.locator('aside .history').first().click()
    await expect(page.locator('.response')).toContainText(text)
  }
  await send('orders', 'shipped')
  await section(page, 'Collections').click()
  await send('products', 'Mechanical Keyboard')
  await badge(page, 'History', 2)
  await page.locator('aside .history').nth(1).click()
  await expect(page.locator('aside .history').nth(1)).toHaveAttribute('aria-current', 'true')
  await expect(url).toHaveValue('{{postieOrigin}}/demo/orders')
  await expect(page.locator('.response')).toContainText('shipped')
  await section(page, 'Collections').click()
  await expect(url).toHaveValue('{{postieOrigin}}/demo/products')
  await expect(page.locator('.response')).toContainText('Mechanical Keyboard')
})

const sharingLabel = 'Share tabs across rail sections'
const sharing = (page: Page) => page.locator('footer').getByRole('button', { name: sharingLabel })

test('settings and footer switch the same preference without losing pins, drafts or selection', async ({
  page,
}) => {
  await page.goto('/')
  await expect(sharing(page)).toHaveAttribute('aria-pressed', 'false')
  await tabAction(page, 'Pin tab')
  const url = page.getByLabel('Request URL')
  await url.fill('{{baseUrl}}/draft')
  await section(page, 'Environments').click()
  await page.locator('.tree').getByText('Development').click()
  const settings = page.locator('header').getByRole('button', { name: 'Settings', exact: true })
  await settings.click()
  const check = page.getByRole('checkbox', { name: sharingLabel })
  await check.check()
  await expect(check).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(sharing(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.filetab')).toHaveCount(4)
  await expect(current(page)).toContainText('Development')
  await section(page, 'History').click()
  await expect(current(page)).toContainText('Development')
  await page.locator('.pinned.filetab').click()
  await expect(url).toHaveValue('{{baseUrl}}/draft')
  await section(page, 'Environments').click()
  await expect(url).toHaveValue('{{baseUrl}}/draft')
  await badge(page, 'Collections', 3)
  await badge(page, 'Environments', 1)
  await sharing(page).click()
  await expect(page.locator('.filetab')).toHaveCount(1)
  await expect(current(page)).toContainText('Development')
  await section(page, 'Collections').click()
  await expect(current(page)).toHaveClass(/pinned/)
  await expect(url).toHaveValue('{{baseUrl}}/draft')
  await settings.click()
  await expect(check).not.toBeChecked()
})

test('shared tools and editor tabs stay reachable when browsing, reloading and returning to separate tabs', async ({
  page,
}) => {
  await page.goto('/')
  await expect(sharing(page)).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('ControlOrMeta+Alt+KeyT')
  await expect(sharing(page)).toHaveAttribute('aria-pressed', 'true')
  await section(page, 'Runner').click()
  await expect(page.getByLabel('Request URL')).toBeVisible()
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(0)
  await newConfiguration(page)
  await page.getByLabel('Iterations', { exact: true }).fill('8')
  await section(page, 'Specs').click()
  await expect(page.getByLabel('Iterations', { exact: true })).toHaveValue('8')
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(2)
  await expect(page.locator('.filetab')).toHaveCount(5)
  await page.locator('.filetab[data-tool="Runner"]').click()
  await expect(page.getByLabel('Iterations', { exact: true })).toHaveValue('8')
  await page.locator('.filetab').getByText('Create product').click()
  await section(page, 'Specs').click()
  await page.reload()
  await expect(sharing(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(section(page, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(current(page)).toContainText('Create product')
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(2)
  await page.keyboard.press('ControlOrMeta+Alt+KeyT')
  await expect(page.locator('.filetab[data-tool]')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'API specifications' })).toBeVisible()
  await section(page, 'Runner').click()
  await expect(page.getByRole('region', { name: 'Collection Runner' })).toBeVisible()
  await section(page, 'Collections').click()
  await expect(current(page)).toContainText('Create product')
  await page.reload()
  await expect(sharing(page)).toHaveAttribute('aria-pressed', 'false')
})

test('shared groups can span sections, and edits to a separated group stay in that section', async ({
  page,
}) => {
  await page.goto('/')
  await sharing(page).click()
  await section(page, 'Environments').click()
  await page.locator('.tree').getByText('Development').click()
  const group = await groupTab(page, 'Get all products', 'Setup')
  await namedTabAction(page, 'Development', 'Add to Setup')
  await expect(group).toHaveAccessibleName('Setup tab group, 2 tabs')
  await sharing(page).click()
  await expect(group).toHaveAccessibleName('Setup tab group, 1 tab')
  await section(page, 'Collections').click()
  await expect(group).toHaveAccessibleName('Setup tab group, 1 tab')
  await sharing(page).click()
  await expect(group).toHaveAccessibleName('Setup tab group, 2 tabs')
  await sharing(page).click()
  await group.click({ button: 'right' })
  await page.getByLabel('Group name').fill('Products')
  await page.getByLabel('Group name').press('Enter')
  await sharing(page).click()
  await expect(group).toHaveAccessibleName('Setup tab group, 1 tab')
  await groupAction(page, group, 'Pin group')
  await expect(page.locator('.pinned.filetab')).toContainText('Development')
  await expect(page.locator('.tabGroup').filter({ hasText: 'Products' })).toHaveCount(1)
})

test('Close all tabs leaves the selected rail and its empty view in place', async ({ page }) => {
  await page.goto('/')
  await newConfiguration(page)
  await page.getByRole('button', { name: 'New runner tab' }).click()
  await badge(page, 'Runner', 2)
  await tabAction(page, 'Close all tabs')
  await expect(section(page, 'Runner')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('heading', { name: 'Runner' })).toBeVisible()
  await badge(page, 'Runner', 0)
  await badge(page, 'Collections', 3)

  await section(page, 'Specs').click()
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  await tabAction(page, 'Close all tabs')
  await expect(section(page, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('heading', { name: 'Specs' })).toBeVisible()
  await badge(page, 'Specs', 0)
  await badge(page, 'Collections', 3)
})

test('closing a shared tab bar keeps the rail being browsed, even with a different active tab', async ({
  page,
}) => {
  await page.goto('/')
  await sharing(page).click()
  await newConfiguration(page)
  await section(page, 'Specs').click()
  await expect(current(page)).toHaveAttribute('data-tool', 'Runner')
  await tabAction(page, 'Close all tabs')
  await expect(section(page, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.filetab')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Specs' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Import another spec' })).toBeVisible()
  await page.reload()
  await expect(section(page, 'Specs')).toHaveAttribute('aria-current', 'true')
  await expect(page.getByRole('button', { name: 'Import another spec' })).toBeVisible()
  await section(page, 'Runner').click()
  await expect(page.getByRole('button', { name: 'New runner tab' })).toBeVisible()
})

test('shared tabs keep one preview per rail and switching to Keep promotes them all', async ({
  page,
}) => {
  await page.route('**/api/load', async (route) => {
    const response = await route.fetch({
      headers: {
        ...route.request().headers(),
        origin: new URL(route.request().url()).origin,
        'sec-fetch-site': 'same-origin',
      },
    })
    const data = await response.json()
    data.environments.push({ id: 'qa', name: 'QA', values: [] })
    await route.fulfill({ response, json: data })
  })
  await page.goto('/')
  const preview = page.locator('.previewTab')
  const keep = page.locator('footer [data-footer=preview]')
  await page.locator('.tree').getByText('Get product by ID', { exact: true }).click()
  await section(page, 'Environments').click()
  await page.locator('.tree').getByText('Development').click()
  await expect(preview).toContainText('Development')
  await page.locator('.tree').getByText('QA', { exact: true }).click()
  await expect(preview).toContainText('QA')
  await badge(page, 'Environments', 1)
  await page.reload()
  await sharing(page).click()
  await expect(preview).toHaveCount(2)
  await page.locator('.tree').getByText('Development').click()
  await expect(preview).toHaveText([/Get product by ID/, /Development/])
  await section(page, 'Collections').click()
  await page.locator('.tree').getByText('Update product', { exact: true }).click()
  await expect(preview).toHaveText([/Update product/, /Development/])
  await section(page, 'Environments').click()
  await keep.click()
  await expect(preview).toHaveCount(0)
  await page.locator('.tree').getByText('QA', { exact: true }).click()
  await badge(page, 'Environments', 2)
  await sharing(page).click()
  await tabAction(page, 'Keep tabs open')
  await expect(keep).toHaveAttribute('aria-pressed', 'false')
  await tabAction(page, 'Close all tabs')
  await page.locator('.tree').getByText('QA', { exact: true }).click()
  await page.locator('.request-content').getByPlaceholder('Key', { exact: true }).fill('pageSize')
  await expect(preview).toHaveCount(0)
  await page.locator('.tree').getByText('Development').click()
  await badge(page, 'Environments', 2)
  await expect(preview).toContainText('Development')
})

test('History reuses an untouched preview and keeps a replayed request', async ({ page }) => {
  await page.goto('/')
  const send = async () => {
    const result = page.waitForResponse('**/api/run')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await (await result).finished()
    await expect(page.locator('.response')).toContainText('200 OK')
  }
  await send()
  await page.locator('.filetab').getByText('Get all orders').click()
  await send()
  await section(page, 'History').click()
  const row = (name: string) => page.locator('aside .history').filter({ hasText: name }).first()
  await row('Get all products').click()
  await expect(page.locator('.previewTab')).toContainText('Get all products')
  await row('Get all orders').click()
  await expect(page.locator('.previewTab')).toContainText('Get all orders')
  await badge(page, 'History', 1)
  await send()
  await expect(page.locator('.previewTab')).toHaveCount(0)
  await row('Get all products').dblclick()
  await expect(page.locator('.previewTab')).toHaveCount(0)
  await badge(page, 'History', 2)
})
