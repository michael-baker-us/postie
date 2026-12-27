import { visibleBox } from './bounds'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './test'

async function anchored(page: Page, trigger: Locator, title: string, align = 'right', up = false) {
  const panel = page.getByRole(title === 'Search Postie' ? 'region' : 'dialog', { name: title })
  await expect(panel).toBeVisible()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.backdrop')).toHaveCount(0)
  const button = await visibleBox(trigger)
  const box = await visibleBox(panel)
  const viewport = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(7)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width - 7)
  expect(box.y).toBeGreaterThanOrEqual(7)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - 7)
  if (up) expect(box.y + box.height).toBeCloseTo(button.y - 6, 0)
  else expect(box.y).toBeCloseTo(button.y + button.height + 6, 0)
  const fraction = align === 'center' ? 0.5 : align === 'left' ? 0 : 1
  const expected = button.x + (button.width - box.width) * fraction
  await expect
    .poll(async () => (await visibleBox(panel)).x)
    .toBeCloseTo(Math.min(viewport.width - box.width - 8, Math.max(8, expected)), 0)
  return panel
}

test('environment list and quick look switch directly and dismiss on toggle, Escape or outside click', async ({
  page,
}) => {
  await page.goto('/')
  const env = page.locator('.environment button').first()
  const peek = page.getByLabel('Environment quick look')
  await env.click()
  const list = await anchored(page, env, 'Select environment')
  await expect(list.getByRole('button', { name: 'Development' })).toBeFocused()
  await page.screenshot({
    path: 'test-results/env-list.png',
    clip: { x: 1010, y: 0, width: 430, height: 300 },
  })
  await peek.click()
  await expect(list).toHaveCount(0)
  const preview = await anchored(page, peek, 'Environment variables')
  await expect(preview).toContainText('baseUrl')
  await page.screenshot({
    path: 'test-results/env-peek.png',
    clip: { x: 1010, y: 0, width: 430, height: 330 },
  })
  await peek.click()
  await expect(preview).toHaveCount(0)
  await env.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await expect(env).toContainText('No environment')
  await peek.click()
  await preview.getByText('Select environment').click()
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(env).toBeFocused()
  await peek.click()
  await page.getByLabel('Request URL').click()
  await expect(preview).toHaveCount(0)
  await expect(page.getByLabel('Request URL')).toBeFocused()
})

test('search opens under the header with keyboard navigation and returns focus on Escape', async ({
  page,
}) => {
  await page.goto('/')
  const search = page.locator('header .search input')
  const input = page.getByRole('combobox', { name: 'Search Postie' })
  const url = page.getByLabel('Request URL')
  await url.focus()
  await page.keyboard.press('ControlOrMeta+k')
  await anchored(page, search, 'Search Postie', 'center')
  await expect(input).toBeFocused()
  await input.fill('product')
  await page.screenshot({
    path: 'test-results/search-popover.png',
    clip: { x: 310, y: 0, width: 820, height: 680 },
  })
  await page.keyboard.press('Escape')
  await expect(url).toBeFocused()
  await search.click()
  await input.fill('Get all')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('listbox').getByRole('option', { selected: true })).toContainText(
    'Get all orders',
  )
  await page.keyboard.press('Enter')
  await expect(page.locator('.filetab.current')).toContainText('Get all orders')
  await expect(input).toHaveAttribute('aria-expanded', 'false')
  await expect(input).toHaveValue('')
})

test('toolbar actions follow their triggers, flip above the footer and stay inside small windows', async ({
  page,
}) => {
  await page.goto('/')
  const header = page.locator('header')
  const settings = header.getByLabel('Settings')
  const workspace = header.getByRole('button', { name: 'Switch workspace · Local Workspace' })
  await workspace.click()
  await anchored(page, workspace, 'Local workspace', 'left')
  await page.setViewportSize({ width: 760, height: 490 })
  for (const [trigger, title, align, up] of [
    [header.getByText('New', { exact: true }), 'Create new', 'left'],
    [page.getByLabel('More actions'), 'Workspace actions'],
    [page.getByLabel('Generate code'), 'Code snippet'],
    [settings, 'Settings'],
    [page.locator('footer').getByLabel('Local only'), 'Local workspace', 'right', true],
    [page.locator('footer').getByLabel('Keyboard shortcuts'), 'Keyboard shortcuts', 'right', true],
  ] as const) {
    await trigger.click()
    await anchored(page, trigger, title, align, up)
    await page.keyboard.press('Escape')
  }
  await settings.click()
  await page.setViewportSize({ width: 1090, height: 640 })
  await anchored(page, settings, 'Settings')
  await header.getByText('Import', { exact: true }).click()
  await expect(page.locator('.backdrop').getByRole('dialog', { name: 'Import' })).toBeVisible()
})

test('quick look keeps secret values masked and scrolls long environments inside the panel', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 490 })
  await page.route('**/api/load', async (route) => {
    const response = await route.fetch({
      headers: {
        ...route.request().headers(),
        origin: new URL(route.request().url()).origin,
        'sec-fetch-site': 'same-origin',
      },
    })
    const data = await response.json()
    const env = data.environments.find((entry: { id: string }) => entry.id === 'development')
    env.name = 'Development environment with a very long name'
    env.values = [
      { key: 'access_token', value: 'never-show-this', type: 'secret' },
      { key: 'endpoint', value: 'https://example.com/' + 'a'.repeat(64) },
      ...Array.from({ length: 35 }, (_, i) => ({ key: 'variable' + i, value: String(i) })),
    ]
    await route.fulfill({ response, json: data })
  })
  await page.goto('/')
  await page.getByLabel('Toggle theme').click()
  const peek = page.getByLabel('Environment quick look')
  await peek.click()
  const panel = await anchored(page, peek, 'Environment variables')
  await expect(panel).toContainText('••••••')
  await expect(panel).not.toContainText('never-show-this')
  await expect(panel.getByText('Edit environment')).toBeInViewport({ ratio: 1 })
  await panel.screenshot({ path: 'test-results/peek-scroll.png' })
  const list = panel.locator('.scroll')
  expect(
    await list.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight),
  ).toBe(true)
  await list.getByText('variable34').scrollIntoViewIfNeeded()
  await expect(list.getByText('variable34')).toBeInViewport()
})
