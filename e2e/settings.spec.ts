import type { Page } from '@playwright/test'
import { choose } from './dropdown'
import { expect, test } from './test'

function controls(page: Page) {
  const panel = page.getByRole('dialog', { name: 'Settings' })
  const footer = page.locator('footer')
  return {
    open: () => page.locator('header').getByLabel('Settings', { exact: true }).click(),
    close: () => page.keyboard.press('Escape'),
    filter: panel.getByRole('searchbox'),
    choice: (name: string) => panel.getByRole('combobox', { name, exact: true }),
    slider: (name: string) => panel.getByRole('slider', { name }),
    panel,
    footer,
  }
}

test('Settings and the footer share size, sidebar, collection and tab controls across rails', async ({
  page,
}) => {
  await page.goto('/')
  const { open, close, choice, slider, footer, panel } = controls(page)
  await page.locator('nav').getByText('Environments').click()
  await page.getByPlaceholder('Filter', { exact: true }).fill('dev')
  await open()
  await choose(choice('App size'), 'Large')
  await expect(footer.getByLabel('App size · Large')).toBeVisible()
  await choose(choice('Collection tree'), 'Collections only')
  await choose(choice('Tab grouping'), 'By folder')
  await expect(page.getByPlaceholder('Filter', { exact: true })).toHaveValue('dev')
  await choose(choice('Sidebar'), 'Navigation rail only')
  await expect(footer.getByLabel('Hide navigation rail')).toBeVisible()
  const sidebar = slider('Sidebar width')
  await sidebar.press('End')
  const preferred = Number(await sidebar.inputValue())
  expect(preferred).toBeGreaterThan(800)
  await close()
  await page.locator('nav').getByText('Collections').click()
  // At the slider's maximum, the editor still has 360 scaled pixels.
  const width = () => page.locator('aside').evaluate((el) => el.getBoundingClientRect().width)
  expect(await width()).toBeCloseTo(preferred * 1.1, 1)
  expect(await page.locator('main').evaluate((el) => el.clientWidth)).toBe(396)
  await page.setViewportSize({ width: 1800, height: 900 })
  await expect.poll(width).toBeCloseTo(preferred * 1.1, 1)
  await footer.getByLabel('Show all folders').click()
  await footer.getByLabel('Restore custom tab groups').click()
  await footer.getByLabel('App size · Large').click()
  await page.reload()
  await open()
  await expect(choice('Sidebar')).toHaveText('Full sidebar')
  await expect(choice('Collection tree')).toHaveText('Collections and folders')
  await expect(choice('Tab grouping')).toHaveText('Custom tab groups')
  await expect(choice('App size')).toHaveText('Small')
  await expect(slider('Sidebar width')).toHaveValue(String(preferred))
  await panel.getByLabel('Reset sidebar width').click()
  await expect(slider('Sidebar width')).toHaveValue('264')
  await choice('App size').click()
  await close()
  await expect(panel).toBeVisible()
  await expect(choice('App size')).toHaveAttribute('aria-expanded', 'false')
  await close()
  await expect(panel).toBeHidden()
})

test('Settings restores collapsed splits, resizes the console and opens shortcuts', async ({ page }) => {
  await page.goto('/')
  const { open, close, filter, slider, footer, panel } = controls(page)
  await open()
  await filter.fill('missing-keyword')
  await expect(panel.getByRole('status')).toContainText('No matching settings')
  await filter.fill('split')
  await panel.getByLabel('Two-pane view').check()
  await slider('Split ratio').press('End')
  await expect(page.getByLabel('Expand response')).toBeVisible()
  await panel.getByText('Split evenly (50/50)').click()
  await expect(slider('Split ratio')).toHaveValue('50')
  await panel.getByText(/Restore.*100\/0/).click()
  await expect(slider('Split ratio')).toHaveValue('100')
  await panel.getByLabel('Show console').check()
  await slider('Console height').press('Home')
  await expect(page.locator('.console')).toHaveCSS('height', '80px')
  await close()
  await footer.getByLabel('Split evenly').click()
  await page.getByLabel('Resize console').press('ArrowUp')
  await open()
  await expect(slider('Console height')).toHaveValue('104')
  await expect(slider('Split ratio')).toHaveValue('50')
  await panel.getByLabel('Reset console height').click()
  await expect(page.locator('.console')).toHaveCSS('height', '252px')
  await panel.getByLabel('Reset split ratio').click()
  await expect(page.getByRole('separator', { name: 'Resize request and response' })).not.toHaveAttribute(
    'aria-valuenow',
    /.+/,
  )
  await filter.fill('shortcuts')
  await panel.getByText('Keyboard shortcuts').click()
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
})

test('workspace search opens response settings and the editor shares the same saved state', async ({
  page,
}) => {
  await page.goto('/')
  const { open, close, filter, panel, choice } = controls(page)
  const input = page.getByRole('combobox', { name: 'Search Postie' })
  await input.fill('in:settings word wrap')
  await page.getByRole('option').filter({ hasText: 'Responses' }).first().click()
  await expect(filter).toHaveValue('Responses')
  await expect(choice('App size')).toHaveCount(0)
  await choose(choice('Body view'), 'Raw')
  await choose(choice('Pretty format'), 'Text')
  await panel.getByLabel('Wrap lines').uncheck()
  await panel.getByLabel('Clear settings search').click()
  await choose(choice('Request tab'), 'Scripts')
  await choose(choice('Script tab'), 'Post-response')
  await close()
  await page.reload()
  await expect(page.locator('.reqTabs .active')).toHaveText('Scripts')
  const response = page.locator('.response')
  await expect(response.getByText('Raw', { exact: true })).toHaveClass(/chosen/)
  await expect(response.getByLabel('Wrap lines')).toHaveAttribute('aria-pressed', 'false')
  await response.getByText('Pretty', { exact: true }).click()
  await expect(response.getByLabel('Response format')).toHaveText('Text')
  await response.getByLabel('Wrap lines').click()
  await open()
  await expect(choice('Body view')).toHaveText('Pretty')
  await expect(panel.getByLabel('Wrap lines')).toBeChecked()
  await expect(choice('Script tab')).toHaveText('Post-response')
})

test('status filters and environment stay aligned with the sidebar and picker', async ({ page }) => {
  await page.goto('/')
  const { open, close, choice, panel, filter } = controls(page)
  await open()
  await filter.fill('status filters')
  const status = panel.getByRole('group', { name: 'Collection status filters' })
  await status.getByText('Open', { exact: true }).click()
  await expect(page.getByLabel('Remove Open filter')).toBeVisible()
  await filter.fill('environment')
  await choose(choice('Active environment'), 'No environment')
  await expect(page.locator('.environment').first()).toContainText('No environment')
  await close()
  await page.getByLabel('Remove Open filter').click()
  await page.locator('.environment button').first().click()
  await page.getByRole('dialog').getByText('Development').click()
  await open()
  await expect(choice('Active environment')).toHaveText('Development')
  await expect(status.getByText('Open', { exact: true })).toHaveAttribute('aria-pressed', 'false')
})

test('request settings links directly to request options and can reveal all settings', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('[data-tour-tab="Settings"]').click()
  await page.getByText('Request timeout and redirects').click()
  const { filter, panel, choice } = controls(page)
  await expect(filter).toHaveValue('Requests')
  await expect(panel.getByLabel('Request timeout (ms)', { exact: true })).toBeVisible()
  await panel.getByLabel('Clear settings search').click()
  await expect(choice('App size')).toBeVisible()
  await choose(choice('Request tab'), 'Body')
  await expect(panel).toHaveCount(0)
  await expect(page.locator('.reqTabs .active')).toHaveText('Body')
})
