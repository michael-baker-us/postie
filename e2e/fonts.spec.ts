import { test, expect } from './test'

test('font previews are temporary, and interface and code choices persist independently', async ({
  page,
}) => {
  await page.goto('/')
  const button = page.locator('footer').getByRole('button', { name: 'Fonts' })
  const picker = page.getByRole('dialog', { name: 'Fonts' })
  const choice = (name: string) => picker.getByRole('button', { name, exact: true })
  const url = page.getByLabel('Request URL')
  const code = page.locator('.response .cm-scroller')
  await expect(code).toHaveCSS('font-family', /^JetBrains,/)
  await expect(url).toHaveCSS('font-family', /^Inter,/)
  await url.focus()
  await page.keyboard.press('ControlOrMeta+Alt+KeyF')
  await expect(choice('Inter')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(choice('IBM Plex Sans')).toBeFocused()
  await expect(url).toHaveCSS('font-family', /IBM Plex Sans/)
  await page.keyboard.press('Escape')
  await expect(url).toBeFocused()
  await expect(url).toHaveCSS('font-family', /^Inter,/)
  await button.click()
  await choice('Fira Code').hover()
  await expect(code).toHaveCSS('font-family', /Fira Code/)
  await page.mouse.move(10, 10)
  await expect(code).toHaveCSS('font-family', /^JetBrains,/)
  await choice('IBM Plex Sans').click()
  await choice('Fira Code').click()
  await expect(url).toHaveCSS('font-family', /IBM Plex Sans/)
  await expect(code).toHaveCSS('font-family', /Fira Code/)
  await choice('Source Code Pro').hover()
  await expect(code).toHaveCSS('font-family', /Source Code Pro/)
  await page.keyboard.press('Escape')
  await expect(code).toHaveCSS('font-family', /Fira Code/)
  await expect(button).toHaveClass(/active/)
  await page.reload()
  await expect(page.locator('aside')).toHaveCSS('font-family', /IBM Plex Sans/)
  await expect(code).toHaveCSS('font-family', /Fira Code/)
  await page.locator('header').getByLabel('Settings').click()
  await page.getByRole('button', { name: /Fonts.*IBM Plex Sans.*Fira Code/ }).click()
  await expect(choice('Fira Code')).toHaveAttribute('aria-current', 'true')
  await expect(choice('IBM Plex Sans')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(choice('Source Sans 3')).toHaveAttribute('aria-current', 'true')
  await expect(url).toHaveCSS('font-family', /Source Sans 3/)
  await expect(code).toHaveCSS('font-family', /Fira Code/)
  await choice('Reset fonts').click()
  await expect(button).not.toHaveClass(/active/)
  await expect(code).toHaveCSS('font-family', /^JetBrains,/)
  await expect(url).toHaveCSS('font-family', /^Inter,/)
  await expect(choice('Reset fonts')).toBeDisabled()
})

test('all code fonts keep both payloads and line numbers in sync without editing the request', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.locator('.request').getByRole('button', { name: 'Body', exact: true }).click()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toBeVisible()
  const body = page.locator('.request .cm-content')
  const original = await body.innerText()
  await page.locator('footer [data-footer=fonts]').click()
  await page.evaluate(() => document.fonts.ready)
  for (const font of ['Fira Code', 'Source Code Pro', 'System Mono', 'JetBrains Mono']) {
    const option = page.getByRole('button', { name: font, exact: true })
    await option.click()
    const family = await option.evaluate((el) => getComputedStyle(el).fontFamily)
    for (const area of ['.request', '.response']) {
      const editor = page.locator(area + ' .cm-editor')
      await expect(editor.locator('.cm-line').first()).toHaveCSS('font-family', family)
      await expect(editor.locator('.cm-gutters')).toHaveCSS('font-family', family)
    }
    await expect(body).toHaveText(original, { useInnerText: true })
  }
})

test('the font picker fits at large app size on a phone and ignores stale preferences', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 460 })
  await page.addInitScript(() => {
    localStorage.setItem('postie.fonts', JSON.stringify({ ui: 'removed', code: 'removed' }))
    localStorage.setItem('postie.appSize', JSON.stringify('Large'))
  })
  await page.goto('/')
  await expect(page.locator('footer [data-footer=size]')).toBeInViewport({ ratio: 1 })
  await page.locator('footer [data-footer=fonts]').click()
  const picker = page.getByRole('dialog', { name: 'Fonts' })
  await expect(picker).toBeInViewport({ ratio: 1 })
  await expect(picker.locator('[aria-current=true]')).toHaveCount(2)
  await expect(picker.getByRole('button', { name: 'Reset fonts' })).toBeDisabled()
  await page.keyboard.press('End')
  await expect(picker.getByRole('button', { name: 'System Mono' })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Enter')
  await expect(picker.getByRole('button', { name: 'System Mono' })).toHaveAttribute(
    'aria-current',
    'true',
  )
})
