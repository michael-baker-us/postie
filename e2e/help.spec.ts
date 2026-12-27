import { test, expect } from './test'

test('search, back, zoom, CLI copy and tour keep the active draft intact', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  await url.fill('{{baseUrl}}/draft')
  const trigger = page.getByRole('button', { name: 'Help & documentation' })
  await trigger.click()
  const help = page.getByRole('dialog', { name: 'Help & documentation' })
  const search = help.getByRole('textbox', { name: 'Search documentation' })
  await expect(search).toBeFocused()
  await search.fill('save a response value')
  await search.press('Enter')
  await expect(help.getByRole('heading', { name: 'Save a response value' })).toBeVisible()
  await search.fill('headers')
  await search.press('Escape')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  const picture = help.getByRole('button', { name: /Enlarge image/ }).first()
  await picture.click()
  await help.getByRole('button', { name: 'Zoom in' }).click()
  await page.keyboard.press('Escape')
  await expect(picture).toBeFocused()
  await help.getByRole('button', { name: 'Back' }).click()
  await expect(search).toHaveValue('save a response value')
  await search.fill('--max-p95')
  await help.locator('.helpHit').filter({ hasText: 'CI, thresholds and reports' }).first().click()
  await help.getByRole('button', { name: 'Copy', exact: true }).first().click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('--max-p95')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await page.keyboard.press('F1')
  await help.getByRole('button', { name: 'Start guided tour' }).click()
  await expect(page.locator('.tourCard')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(url).toHaveValue('{{baseUrl}}/draft')
})

test('every bundled guide opens with a local visual or code sample', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.getByRole('button', { name: 'Help & documentation' }).click()
  const groups = page.locator('.helpIndex button[aria-expanded]')
  await expect(groups).toHaveCount(9)
  let total = 0
  for (const section of await groups.all()) {
    if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click()
    for (const item of await page.locator('.helpChildren button').all()) {
      const title = await item.innerText()
      await item.click()
      await expect(page.locator('.helpPage h1')).toHaveText(title)
      const article = page.locator('.helpArticle')
      await expect(article.locator('img,pre').first(), title).toBeVisible()
      await expect
        .poll(
          () =>
            article
              .locator('img')
              .evaluateAll((images) =>
                images.every(
                  (i) =>
                    i instanceof HTMLImageElement &&
                    i.naturalWidth > 0 &&
                    i.src.startsWith(location.origin),
                ),
              ),
          { message: title },
        )
        .toBe(true)
      expect(await article.evaluate((a) => a.scrollWidth <= a.clientWidth + 1), title).toBe(true)
      total++
    }
  }
  expect(total).toBeGreaterThan(50)
  expect(errors).toEqual([])
})

test('help fits a narrow screen and the CLI reference includes the shipped options', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 670 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Help & documentation' }).click()
  await page.getByRole('button', { name: 'Browse topics' }).click()
  await page.getByRole('button', { name: 'Command line', exact: true }).click()
  await page.locator('.helpIndex').getByText('CLI command reference').click()
  await expect(page.locator('.helpArticle')).toContainText('--timeout-script')
  expect(await page.locator('.helpContent').evaluate((a) => a.scrollWidth <= a.clientWidth)).toBe(true)
  await page.getByRole('button', { name: 'Close help' }).click()
  await expect(page.locator('.helpCenter')).toHaveCount(0)
})
