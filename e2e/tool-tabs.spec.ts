import { visibleBox } from './bounds'
import type { Locator, Page } from '@playwright/test'
import { test, expect } from './test'
import { choose } from './dropdown'
import { newConfiguration } from './runner'
import { tab, tabAction, groupTab, groupAction } from './tabs'

const button = (root: Page | Locator, name: string) => root.getByRole('button', { name, exact: true })
const rail = (page: Page, name: string) => button(page.locator('nav'), name)
const indicator = (page: Page, name: string) => button(page.locator('aside'), 'Show tab for ' + name)
const panel = (page: Page) => page.getByRole('region', { name: 'Collection Runner' })
async function create(page: Page, name: string, collection: string) {
  const pane = panel(page)
  await newConfiguration(page)
  await choose(pane.getByLabel('Collection', { exact: true }), collection)
  await button(pane, 'Save configuration').click()
  await pane.getByLabel('Configuration name').fill(name)
  await button(pane, 'Save').click()
  await expect(tab(page, name)).toHaveClass(/current/)
}

test('runner tabs retain independent setup, results, dirty markers and pins', async ({ page }) => {
  await page.goto('/')
  const pane = panel(page)
  const iterations = pane.getByLabel('Iterations', { exact: true })
  await create(page, 'Catalog smoke', 'Storefront API')
  await tabAction(page, 'Catalog smoke', 'Pin tab')
  await expect(indicator(page, 'Catalog smoke')).toHaveAccessibleDescription('Pinned tab')
  await page.keyboard.press('Escape')
  await expect(tab(page, 'Catalog smoke')).toHaveClass(/current/)
  await iterations.fill('3')
  await expect(indicator(page, 'Catalog smoke')).toHaveAccessibleDescription(/Unsaved changes/)
  await create(page, 'Login smoke', 'Authentication')
  await expect(rail(page, 'Runner')).toHaveAttribute('data-tab-count', '2')
  await button(pane, 'Run Authentication').click()
  await expect(pane).toContainText('Run complete')
  await indicator(page, 'Catalog smoke').click()
  await expect(iterations).toHaveValue('3')
  await tab(page, 'Login smoke').click()
  await expect(pane).toContainText('Run complete')
  await button(page.locator('aside'), 'Catalog smoke').click()
  await expect(page.locator('.filetab')).toHaveCount(2)
  await iterations.fill('1')
  await expect(indicator(page, 'Catalog smoke')).toHaveAccessibleDescription('Pinned tab')
  await page.reload()
  await expect(tab(page, 'Catalog smoke')).toHaveClass(/pinned/)
  await expect(iterations).toHaveValue('1')
  await expect(indicator(page, 'Login smoke')).toHaveAccessibleDescription('Open tab')
  await tabAction(page, 'Catalog smoke', 'Close unpinned tabs')
  await expect(page.locator('.filetab')).toHaveCount(1)
  await expect(indicator(page, 'Login smoke')).toHaveCount(0)
  await button(page.locator('aside'), 'Login smoke').click()
  await expect(rail(page, 'Runner')).toHaveAttribute('data-tab-count', '2')
  await expect(pane.getByLabel('Collection', { exact: true })).toHaveText('Authentication')
  await iterations.fill('4')
  await page.keyboard.press('Escape')
  await button(page.getByRole('dialog'), 'Discard').click()
  await expect(tab(page, 'Catalog smoke')).toHaveClass(/current/)
  await expect(rail(page, 'Runner')).toHaveAttribute('data-tab-count', '1')
})

test('spec tabs keep independent views and support the regular tab groups, pins and close actions', async ({
  page,
}) => {
  await page.goto('/')
  await rail(page, 'Specs').click()
  const viewer = page.getByRole('region', { name: 'API specifications' })
  const pet = page
    .locator('aside .profileRow')
    .filter({ hasText: 'Swagger Petstore' })
    .locator('button')
    .first()
  await pet.click()
  const filter = viewer.getByPlaceholder('Filter by path, tag or operation')
  await filter.fill('petId')
  await button(page, 'Import another spec').click()
  const dialog = page.getByRole('dialog')
  await dialog
    .locator('textarea')
    .fill(
      JSON.stringify({ openapi: '3.0.3', info: { title: 'Secondary API', version: '1' }, paths: {} }),
    )
  await button(dialog, 'Import spec').click()
  await expect(viewer.getByRole('heading', { name: 'Secondary API' })).toBeVisible()
  await button(viewer, 'Source').click()
  await expect(rail(page, 'Specs')).toHaveAttribute('data-tab-count', '2')
  await pet.click()
  await expect(filter).toHaveValue('petId')
  await indicator(page, 'Secondary API').click()
  await expect(viewer.locator('.specSource')).toBeVisible()
  await expect(page.locator('.filetab')).toHaveCount(2)
  const group = await groupTab(page, 'Secondary API', 'References')
  await tabAction(page, 'Swagger Petstore', 'Add to References')
  await groupAction(page, group, 'Pin group')
  await expect(indicator(page, 'Secondary API')).toHaveAccessibleDescription('Pinned tab')
  await group.click()
  await expect(page.locator('.filetab')).toHaveCount(0)
  await indicator(page, 'Secondary API').click()
  await expect(page.locator('.pinned.filetab')).toHaveCount(2)
  await page.reload()
  await expect(viewer.getByRole('heading', { name: 'Secondary API' })).toBeVisible()
  await expect(page.locator('.pinned.filetab')).toHaveCount(2)
  await button(viewer, 'Remove spec').click()
  await button(viewer, 'Remove file').click()
  await expect(viewer.getByRole('heading', { name: /Swagger Petstore/ })).toBeVisible()
  await expect(rail(page, 'Specs')).toHaveAttribute('data-tab-count', '1')
  await expect(indicator(page, 'Secondary API')).toHaveCount(0)
})

test('specs with the same title show the version or filename in each tab', async ({ page }) => {
  await page.goto('/')
  await rail(page, 'Specs').click()
  for (const version of ['1', '2', '2']) {
    await button(page, 'Import another spec').click()
    const dialog = page.getByRole('dialog')
    await dialog
      .locator('textarea')
      .fill(JSON.stringify({ openapi: '3.0.3', info: { title: 'Orders API', version }, paths: {} }))
    await button(dialog, 'Import spec').click()
    await expect(dialog).toBeHidden()
  }
  await expect(page.locator('.filetab span')).toHaveText([
    'Orders API · 1',
    'Orders API · orders-api-2.openapi.json',
    'Orders API · orders-api-3.openapi.json',
  ])
  for (let i = 0; i < 3; i++) {
    const viewer = page.getByRole('region', { name: 'API specifications' })
    await button(viewer, 'Remove spec').click()
    await button(viewer, 'Remove file').click()
    await expect(rail(page, 'Specs')).toHaveAttribute('data-tab-count', String(Math.max(1, 2 - i)))
  }
  await expect(tab(page, 'Swagger Petstore')).toBeVisible()
})

test('Escape cancels a runner tab drag without closing either setup', async ({ page }) => {
  await page.goto('/')
  await newConfiguration(page)
  await button(page, 'New runner tab').click()
  const tabs = page.locator('.filetab')
  const first = await visibleBox(tabs.first())
  await tabs.last().hover()
  await page.mouse.down()
  await page.mouse.move(first.x + 5, first.y + first.height / 2, { steps: 5 })
  await expect(tabs.last()).toHaveClass(/moving/)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(tabs.locator('span')).toHaveText(['New configuration', 'New configuration 2'])
  await expect(tabs.last()).toHaveClass(/current/)
})
