import type { Page } from '@playwright/test'
import { test, expect } from './test'

const trigger = (page: Page) => page.locator('header .workspace')
const menu = (page: Page) => page.getByRole('dialog', { name: 'Local workspace' })
const url = (page: Page) => page.getByLabel('Request URL')
const choose = async (page: Page, name: string) => {
  await trigger(page).click()
  await menu(page).getByRole('button', { name, exact: true }).click()
  await expect(trigger(page)).toHaveText(name)
}
async function create(page: Page, name: string) {
  await trigger(page).click()
  await menu(page).getByRole('button', { name: 'New workspace' }).click()
  await menu(page).getByLabel('Workspace name').fill(name)
  await menu(page).getByRole('button', { name: 'Create workspace' }).click()
  await expect(trigger(page)).toHaveText(name)
}
const file = (name: string, data: unknown) => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(data)),
})

test('switch workspaces with identical request IDs and keep drafts, undo, results, history and environments separate', async ({
  page,
}) => {
  const loaded = page.waitForResponse('**/api/load')
  await page.goto('/')
  const original = await (await loaded).json()
  if (!original.example) await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('200 OK')).toBeVisible()
  const before = await url(page).inputValue()
  await url(page).fill('{{baseUrl}}/draft')
  await create(page, 'Payments team')
  await expect(page.locator('.filetab')).toHaveCount(0)
  await expect(page.locator('.tree')).toHaveCount(0)
  await expect(page.getByLabel('Undo', { exact: true })).toBeDisabled()
  await page.locator('header').getByText('Import', { exact: true }).click()
  await page.locator('input[type=file]').setInputFiles([
    file('collection.json', {
      info: { name: 'Private collection', _postman_id: 'store' },
      item: [
        {
          name: 'Private request',
          id: 'list-products',
          request: { method: 'GET', url: '{{host}}/orders' },
        },
      ],
    }),
    file('env.json', {
      id: 'development',
      name: 'Private env',
      values: [{ key: 'host', value: '{{postieOrigin}}/demo' }],
    }),
  ])
  await expect(url(page)).toHaveValue('{{host}}/orders')
  await expect(page.locator('.response')).not.toContainText('200 OK')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response')).toContainText('shipped')
  await page.locator('nav').getByText('History').click()
  await expect(page.locator('.history')).toHaveCount(1)
  await choose(page, 'Local Workspace')
  await expect(url(page)).toHaveValue('{{baseUrl}}/draft')
  await expect(page.locator('.environment')).toContainText('Development')
  await expect(page.locator('.response')).toContainText('Wireless Headphones')
  await expect(page.locator('.tree').filter({ hasText: 'Private collection' })).toHaveCount(0)
  await page.getByLabel('Undo', { exact: true }).click()
  await expect(url(page)).toHaveValue(before)
  await page.locator('nav').getByText('History').click()
  await expect(page.locator('.history')).toHaveCount(original.example ? 0 : 1)
  await expect(page.locator('.history').filter({ hasText: 'Private request' })).toHaveCount(0)
  await choose(page, 'Payments team')
  await expect(page.locator('.history')).toHaveCount(1)
  await expect(page.locator('.environment')).toContainText('Private env')
  await expect(url(page)).toHaveCount(0)
  await page.locator('nav').getByText('Collections').click()
  await expect(page.locator('.response')).toContainText('shipped')
  await trigger(page).click()
  await expect(menu(page).locator('code')).toContainText('/workspaces/payments-team')
  await menu(page).screenshot({ path: 'test-results/workspace-picker.png' })
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(trigger(page)).toHaveText('Payments team')
  await expect(url(page)).toHaveValue('{{host}}/orders')
  const reload = page.waitForResponse('**/api/load')
  await choose(page, 'Local Workspace')
  expect((await (await reload).json()).revision).toBe(original.revision)
})

test('rename without moving files and switch back with an unsaved scratch tab', async ({ page }) => {
  await page.goto('/')
  await page.setViewportSize({ width: 760, height: 600 })
  await create(page, 'Dev lab')
  await page.locator('main').getByText('New request', { exact: true }).click()
  await url(page).fill('https://example.test/unsaved')
  await trigger(page).click()
  const panel = menu(page)
  const folder = await panel.locator('code').innerText()
  await panel.getByRole('button', { name: 'Rename workspace' }).click()
  await panel.getByLabel('Workspace name').fill('local workspace')
  await panel.getByRole('button', { name: 'Save name' }).click()
  await expect(panel.getByRole('alert')).toContainText('already exists')
  await panel.getByLabel('Workspace name').fill('Lab renamed')
  await panel.getByRole('button', { name: 'Save name' }).click()
  await expect(trigger(page)).toHaveText('Lab renamed')
  await expect(panel.locator('code')).toHaveText(folder)
  await page.keyboard.press('Escape')
  await choose(page, 'Local Workspace')
  await expect(url(page)).not.toHaveValue('https://example.test/unsaved')
  await choose(page, 'Lab renamed')
  await expect(url(page)).toHaveValue('https://example.test/unsaved')
})

test('two browser tabs keep their own workspace when saving and exporting', async ({
  page,
  context,
}) => {
  await page.goto('/')
  const other = await context.newPage()
  await other.goto('/')
  await expect(trigger(other)).toHaveText('Local Workspace')
  await create(page, 'Parallel')
  await page.getByLabel('New collection').click()
  await page.getByLabel('Name', { exact: true }).fill('Second project')
  await page.getByRole('dialog').getByText('Save', { exact: true }).click()
  await expect(page.getByLabel('Actions for Second project')).toBeVisible()
  await other.reload()
  await expect(trigger(other)).toHaveText('Local Workspace')
  await expect(other.getByLabel('Actions for Second project')).toHaveCount(0)
  await page.getByLabel('Actions for Second project').click()
  await page
    .locator('.treeMenu')
    .getByText(/Export/)
    .click()
  const exported = page.waitForResponse('**/api/export')
  await page.getByRole('button', { name: 'Download JSON' }).click()
  expect((await (await exported).json()).data.info.name).toBe('Second project')
})
