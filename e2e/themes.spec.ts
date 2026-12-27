import { test, expect } from './test'

test('hover and keyboard previews are temporary and each mode remembers its chosen palette', async ({
  page,
}) => {
  await page.goto('/')
  const app = page.locator('.app')
  const trigger = page.getByLabel('Choose theme')
  const toggle = page.getByLabel('Toggle theme')
  const picker = page.getByRole('dialog', { name: 'Color theme' })
  const choice = (name: string) => picker.getByRole('button', { name, exact: true })
  const active = (id: string) => expect(app).toHaveAttribute('data-theme', id)
  await trigger.click()
  await expect(choice('Light')).toBeFocused()
  await choice('Dracula').hover()
  await active('dracula')
  expect(await page.evaluate(() => localStorage.getItem('postie.theme'))).toBe('"light"')
  await page.screenshot({ path: 'test-results/theme-preview.png' })
  await page.keyboard.press('Escape')
  await active('light')
  await expect(trigger).toBeFocused()
  await trigger.press('Enter')
  await page.keyboard.press('ArrowDown')
  await expect(choice('Solarized Light')).toBeFocused()
  await active('solarized-light')
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  await page.locator('header').getByLabel('Settings').click()
  await page.getByRole('button', { name: /Color theme/ }).click()
  await choice('Tokyo Night').click()
  await active('tokyo-night')
  await page.reload()
  await active('tokyo-night')
  await expect(toggle).toHaveAccessibleDescription('Switch to Solarized Light')
  await toggle.click()
  await active('solarized-light')
  await toggle.click()
  await active('tokyo-night')
})

test('every palette styles the editor, app and send button and fits a compact window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 600 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const property = page
    .locator('.response .cm-line span')
    .filter({ hasText: /^"data"$/ })
    .first()
  await expect(property).toBeVisible()
  await page
    .locator('footer')
    .getByRole('button', { name: /App size/ })
    .click()
  const trigger = page.getByLabel('Choose theme')
  await trigger.click()
  const picker = page.getByRole('dialog', { name: 'Color theme' })
  const samples = await picker.locator('.themeSample').evaluateAll((elements) =>
    elements.map((el) => ({
      id: el.dataset.theme!,
      mode: el.dataset.mode!,
      bg: getComputedStyle(el).backgroundColor,
      name: el.parentElement!.textContent!,
    })),
  )
  expect(samples.length).toBe(14)
  for (const { id, name, mode, bg } of samples) {
    await picker.getByRole('button', { name, exact: true }).click()
    const app = page.locator('.app')
    await expect(app).toHaveAttribute('data-theme', id)
    await expect(app).toHaveCSS('color-scheme', mode)
    await expect(app).toHaveCSS('background-color', bg)
    const [action, keyColor] = await app.evaluate((el) => {
      const probe = document.createElement('div')
      probe.style.background = 'var(--action)'
      probe.style.color = 'var(--property)'
      el.append(probe)
      const css = getComputedStyle(probe)
      const colors = [css.backgroundColor, css.color]
      probe.remove()
      return colors
    })
    await expect(page.locator('.send > button').first()).toHaveCSS('background-color', action)
    await expect(property).toHaveCSS('color', keyColor)
    await trigger.click()
    await expect(picker).toBeInViewport({ ratio: 1 })
    expect(
      await picker.evaluate((el) =>
        [el, ...el.querySelectorAll('button,.themeGrid')]
          .filter((n) => n.scrollWidth > n.clientWidth)
          .map((n) => n.className),
      ),
      id,
    ).toEqual([])
    if (id === 'mocha') await page.screenshot({ path: 'test-results/theme-narrow.png' })
  }
})

test('invalid stored settings fall back safely, and leaving the theme grid cancels preview', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('postie.theme', JSON.stringify('removed'))
    localStorage.setItem('postie.preferredThemes', JSON.stringify({ light: 'dracula', dark: 'missing' }))
    localStorage.setItem('postie.tabs', 'not json')
  })
  await page.goto('/')
  const app = page.locator('.app')
  await expect(app).toHaveAttribute('data-theme', 'light')
  await page.getByLabel('Toggle theme').click()
  await expect(app).toHaveAttribute('data-theme', 'dark')
  await page.getByLabel('Choose theme').click()
  const grid = page.locator('.themeGrid')
  const option = grid.getByRole('button', { name: 'Nord', exact: true })
  await option.hover()
  await expect(app).toHaveAttribute('data-theme', 'nord')
  await page.mouse.move(12, 12)
  await expect(app).toHaveAttribute('data-theme', 'dark')
  await page.keyboard.press('ArrowLeft')
  await expect(app).toHaveAttribute('data-theme', 'latte')
  await page.keyboard.press('ArrowUp')
  await expect(app).toHaveAttribute('data-theme', 'github-light')
  await page.keyboard.press('ArrowRight')
  await expect(app).toHaveAttribute('data-theme', 'solarized-light')
  await page.keyboard.press('Escape')
  await expect(app).toHaveAttribute('data-theme', 'dark')
})
test.describe('touch navigation', () => {
  test.use({ hasTouch: true })
  test('a tap applies a theme without waiting for a mouse preview', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Choose theme').tap()
    await page.getByRole('button', { name: 'Gruvbox Dark' }).tap()
    await expect(page.locator('.app')).toHaveAttribute('data-theme', 'gruvbox')
  })
})
