import { visibleBox } from './bounds'
import { choose } from './dropdown'
import { expect, test } from './test'

test('sidebar section, visibility and console layout survive reloads in both directions', async ({
  page,
}) => {
  await page.goto('/')
  const sidebar = page.locator('aside')
  const footer = page.locator('footer')
  const consolePanel = page.locator('.console')
  await expect(sidebar).toBeVisible()
  await expect(consolePanel).toHaveCount(0)
  await page.locator('nav').getByText('Environments').click()
  await footer.getByLabel('Collapse sidebar').click()
  await footer.getByLabel('Show console').click()
  await page.getByLabel('Resize console').press('ArrowUp')
  const height = (await visibleBox(consolePanel)).height
  await page.reload()
  await expect(footer.getByLabel('Hide navigation rail')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('nav')).toBeVisible()
  await expect(sidebar).toBeHidden()
  await expect(footer.getByLabel('Hide console')).toHaveClass(/active/)
  await expect(consolePanel).toBeVisible()
  expect((await visibleBox(consolePanel)).height).toBe(height)
  await footer.getByLabel('Hide navigation rail').click()
  await page.reload()
  await expect(footer.getByLabel('Expand sidebar')).toHaveClass(/active/)
  await expect(page.locator('nav')).toBeHidden()
  await expect(sidebar).toBeHidden()
  await expect(page.locator('.sideHandle')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Alt+Digit1')
  await expect(sidebar).toBeVisible()
  await expect(sidebar.locator('.sideTitle strong')).toHaveText('Environments')
  await consolePanel.getByLabel('Close console').click()
  await page.reload()
  await expect(sidebar.locator('.sideTitle strong')).toHaveText('Environments')
  await expect(footer.getByLabel('Show console')).toBeVisible()
  await expect(consolePanel).toHaveCount(0)
})

test('the previous collapsed preference opens in rail mode and restores the saved width', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('postie.sidebar', 'false')
    localStorage.setItem('postie.width', '315')
  })
  await page.goto('/')
  await expect(page.locator('aside')).toBeHidden()
  await expect(page.getByLabel('Hide navigation rail')).toHaveClass(/active/)
  await page.locator('nav').getByText('Collections').click()
  await expect(page.locator('aside')).toHaveCSS('width', '315px')
  await expect(page.getByLabel('Collapse sidebar')).not.toHaveClass(/active/)
})

test('status filters survive collapsing Collections from the navigation rail and refreshing', async ({
  page,
}) => {
  await page.goto('/')
  const collections = page.locator('nav').getByText('Collections')
  await page.getByLabel('Filter by tab status').click()
  await page.getByRole('checkbox', { name: 'Open', exact: true }).check()
  await page.getByPlaceholder('Filter', { exact: true }).fill('orders')
  await collections.click()
  await page.reload()
  await expect(page.getByLabel('Hide navigation rail')).toHaveClass(/active/)
  await collections.click()
  await expect(page.getByLabel('Remove Open filter')).toBeVisible()
  await expect(page.getByPlaceholder('Filter', { exact: true })).toHaveValue('')
  await expect(page.locator('.tree:has(.method)')).toHaveCount(3)
})

test('response display preferences survive reloads and switching requests', async ({ page }) => {
  await page.goto('/')
  const response = page.locator('.response')
  const wrap = response.getByLabel('Wrap lines')
  const format = response.getByLabel('Response format')
  const raw = response.getByRole('button', { name: 'Raw', exact: true })
  await expect(wrap).toHaveAttribute('aria-pressed', 'true')
  await expect(format).toHaveAttribute('value', 'Auto')
  await choose(format, 'Text')
  await wrap.click()
  await raw.click()
  await response.getByRole('button', { name: /Headers/ }).click()
  await page.reload()
  await expect(response.locator('.tabs .active')).toContainText('Headers')
  await response.getByRole('button', { name: 'Body', exact: true }).click()
  await expect(raw).toHaveClass(/chosen/)
  await expect(wrap).toHaveAttribute('aria-pressed', 'false')
  await page.locator('.filetab').getByText('Get all orders').click()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(raw).toHaveClass(/chosen/)
  await response.getByRole('button', { name: 'Pretty', exact: true }).click()
  await expect(format).toHaveAttribute('value', 'Text')
  await choose(format, 'Auto')
  await expect(response.locator('.toolbar .select')).toHaveText(/^JSON/)
})
