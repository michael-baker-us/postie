import { visibleBox } from './bounds'
import type { Page } from '@playwright/test'
import { expect, test } from './test'

const press = (page: Page, number: number) => page.keyboard.press('ControlOrMeta+Alt+Digit' + number)

test('Postie handles its shortcuts before an embedded browser claims unhandled keys', async ({
  page,
}) => {
  // VS Code installs a window listener before the page loads.
  await page.addInitScript(() => {
    window.forwardedKeys = []
    window.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || !/^(Digit|Key)/.test(event.code)) return
      if (!event.metaKey && !event.ctrlKey) return
      window.forwardedKeys.push(event.code)
      event.preventDefault()
    })
  })
  await page.goto('/')
  await page.getByLabel('Request URL').focus()
  await press(page, 5)
  await expect(page.locator('.console')).toBeVisible()
  await page.keyboard.press('ControlOrMeta+KeyK')
  await expect(page.getByRole('region', { name: 'Search Postie' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+KeyB')
  await page.keyboard.press('ControlOrMeta+Shift+KeyK')
  expect(await page.evaluate(() => window.forwardedKeys)).toEqual(['KeyB', 'KeyK'])
})

test('footer shortcuts follow the button order, preserve focus and respect unavailable actions', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const footer = page.locator('footer')
  const url = page.getByLabel('Request URL')
  const original = await url.inputValue()
  await url.focus()
  await press(page, 1)
  await expect(page.locator('aside')).toBeHidden()
  await press(page, 2)
  await press(page, 3)
  await press(page, 4)
  await expect(footer.getByLabel('Group tabs by folder')).toBeVisible()
  await press(page, 1)
  await expect(page.locator('nav')).toBeHidden()
  await expect(footer.getByLabel('Expand sidebar')).toHaveClass(/active/)
  await expect(url).toBeFocused()
  await press(page, 1)
  await expect(page.locator('nav')).toBeVisible()
  await expect(page.locator('aside')).toBeVisible()
  await expect(footer.getByLabel('Show collections only')).toBeVisible()
  await expect(footer.getByLabel('Keep tabs open')).toHaveAttribute('aria-pressed', 'false')
  await press(page, 2)
  await expect(footer.getByLabel('Show all folders')).toBeVisible()
  await press(page, 3)
  await expect(footer.getByLabel('Keep tabs open')).toHaveAttribute('aria-pressed', 'true')
  await press(page, 4)
  await expect(footer.getByLabel('Restore custom tab groups')).toBeVisible()
  await press(page, 5)
  await expect(page.locator('.console')).toBeVisible()
  await press(page, 5)
  await expect(page.locator('.console')).toHaveCount(0)
  const divider = page.getByRole('separator', { name: 'Resize request and response' })
  await press(page, 7)
  await expect(divider).toHaveAttribute('aria-valuenow', '50')
  await press(page, 6)
  await expect(divider).toHaveAttribute('aria-orientation', 'vertical')
  await expect(footer.locator('.splitToggle button')).toBeDisabled()
  await press(page, 7)
  await expect(divider).toHaveAttribute('aria-valuenow', '50')
  await expect(url).toBeFocused()
  await expect(url).toHaveValue(original)
  await divider.press('ArrowRight')
  const custom = (await divider.getAttribute('aria-valuenow'))!
  await press(page, 7)
  await expect(divider).toHaveAttribute('aria-valuenow', '50')
  await press(page, 7)
  await expect(divider).toHaveAttribute('aria-valuenow', custom)
  await press(page, 8)
  await expect(page.getByRole('dialog', { name: 'Local workspace' })).toBeVisible()
  await press(page, 5)
  await expect(page.locator('.console')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await press(page, 9)
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
})

test('each footer button shows the matching key in its tooltip and the shortcuts dialog', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 640 })
  await page.goto('/')
  const buttons = page.locator('footer button')
  const bindings = [1, 2, 3, 'T', 4, 5, 6, 7, 8, 9, 'F', 0]
  await expect(buttons).toHaveCount(bindings.length)
  const mac = await page.evaluate(() => navigator.platform.toLowerCase().includes('mac'))
  const keys = []
  for (const [i, n] of bindings.entries()) {
    const button = buttons.nth(i)
    await expect(button).toHaveAttribute('aria-keyshortcuts', (mac ? 'Meta' : 'Control') + '+Alt+' + n)
    await button.hover()
    const tip = page.getByRole('tooltip')
    const label = (mac ? '⌘⌥' : 'Ctrl+Alt+') + n
    await expect(tip.locator('kbd')).toHaveText(label)
    const bounds = await visibleBox(tip)
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(760)
    keys.push(label)
  }
  await page.mouse.move(30, 50)
  await press(page, 9)
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await expect(dialog).toBeVisible()
  expect((await dialog.locator('kbd').allTextContents()).slice(-bindings.length)).toEqual(keys)
  await expect(dialog.locator('kbd').last()).toBeInViewport({ ratio: 1 })
  await dialog.screenshot({ path: 'test-results/shortcuts.png' })
})

test('Ctrl+Alt shortcuts work in the body editor and ignore held keys', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'platform', { value: 'Win32' }))
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.locator('.reqTabs').getByText('Body').click()
  const editor = page.locator('.bodyeditor .cm-content')
  await editor.click()
  const body = await editor.innerText()
  await expect(page.getByLabel('Show console')).toHaveAttribute('aria-keyshortcuts', 'Control+Alt+5')
  await page.keyboard.down('Control')
  await page.keyboard.down('Alt')
  await page.keyboard.down('Digit5')
  await page.keyboard.down('Digit5')
  await page.keyboard.up('Digit5')
  await page.keyboard.up('Alt')
  await page.keyboard.up('Control')
  await expect(page.locator('.console')).toBeVisible()
  await expect(editor).toBeFocused()
  expect(await editor.innerText()).toBe(body)
  await page.keyboard.press('Control+Alt+Digit9')
  await expect(page.getByRole('dialog').locator('kbd').last()).toHaveText('Ctrl+Alt+0')
})

test('app size cycles the full interface, keeps the editor focused and survives reloads', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const button = page.locator('footer').getByRole('button', { name: /App size/ })
  const measure = () =>
    page.evaluate(() => [
      ...['header', 'nav button', 'footer'].map(
        (selector) => document.querySelector(selector)!.getBoundingClientRect().height,
      ),
      ...['.treeview', '.filetab', '.response .cm-editor'].map((selector) =>
        parseFloat(getComputedStyle(document.querySelector(selector)!).fontSize),
      ),
      document.querySelector('aside')!.getBoundingClientRect().width,
      document.querySelector('footer button svg')!.getBoundingClientRect().width,
    ])
  await expect(button).toHaveAccessibleName('App size · Medium')
  const medium = await measure()
  expect(medium[0]).toBe(46)
  await button.click()
  await expect(page.getByRole('tooltip')).toContainText('App size · Large')
  const large = await measure()
  for (const [i, value] of medium.entries()) expect(large[i]).toBeGreaterThan(value)
  await page.reload()
  await expect(button).toHaveAccessibleName('App size · Large')
  await expect(page.getByText('200 OK')).toBeVisible()
  expect(await measure()).toEqual(large)
  const url = page.getByLabel('Request URL')
  await url.focus()
  await press(page, 0)
  await expect(url).toBeFocused()
  await expect(button).toHaveAccessibleName('App size · Small')
  const small = await measure()
  for (const [i, value] of medium.entries()) expect(small[i]).toBeLessThan(value)
  await button.click()
  await expect(button).toHaveAccessibleName('App size · Medium')
  expect(await measure()).toEqual(medium)
})

test('the size button and popovers stay in bounds on narrow windows at each size', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 600 })
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const button = page.locator('footer').getByRole('button', { name: /App size/ })
  for (const size of ['Large', 'Small', 'Medium']) {
    await button.click()
    await expect(button).toHaveAccessibleName('App size · ' + size)
    await expect(button).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('tooltip')).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: 'test-results/size-' + size + '.png' })
    const settings = page.locator('header').getByLabel('Settings', { exact: true })
    await expect(settings).toBeInViewport({ ratio: 1 })
    await settings.click()
    await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
  }
})

test('resizing the sidebar and maximizing the console respect the app size', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  await press(page, 0)
  const handle = page.locator('.sideHandle')
  const start = await visibleBox(handle)
  await page.mouse.move(start.x + 2, start.y + 40)
  await page.mouse.down()
  await page.mouse.move(start.x + 42, start.y + 40)
  await page.mouse.up()
  expect((await visibleBox(handle)).x).toBeCloseTo(start.x + 40, 0)
  await press(page, 0)
  await press(page, 5)
  await page.getByRole('separator', { name: 'Resize console' }).press('End')
  await press(page, 0)
  await press(page, 0)
  await expect
    .poll(async () => {
      const tabs = await visibleBox(page.locator('.tabstrip'))
      const panel = await visibleBox(page.locator('.console'))
      return panel.y - tabs.y - tabs.height
    })
    .toBeCloseTo(0, 0)
  await expect(page.locator('footer')).toBeInViewport({ ratio: 1 })
})
