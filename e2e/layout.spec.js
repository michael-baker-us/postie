import { test, expect } from './test'

test('compact navigation fits at narrow widths and resizing the sidebar follows the pointer', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('nav').getByText('Environments').click()
  await page.evaluate(() => document.fonts.ready)
  const handle = page.locator('.sideHandle')
  const start = await handle.boundingBox()
  await page.mouse.move(start.x + 1, start.y + 40)
  await page.mouse.down()
  await page.mouse.move(start.x + 41, start.y + 40)
  await page.mouse.up()
  expect((await handle.boundingBox()).x).toBeCloseTo(start.x + 40, 0)
  for (const width of [1440, 1021, 760]) {
    await page.setViewportSize({ width, height: 720 })
    const controls = page.locator('nav button, header button:visible, header')
    expect(
      await controls.evaluateAll((elements) =>
        elements.every((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight),
      ),
    ).toBeTruthy()
    await page.screenshot({
      path: 'test-results/navigation-' + width + '.png',
      clip: { x: 0, y: 0, width, height: 230 },
    })
  }
})

test('one orientation button mirrors the current layout and explains the next action', async ({
  page,
}) => {
  await page.goto('/')
  const group = page.getByRole('group', { name: 'Request and response layout' })
  const buttons = group.getByRole('button')
  const orientation = buttons.first()
  const tip = group.getByRole('tooltip')
  await expect(buttons).toHaveCount(2)
  await orientation.hover()
  await expect(orientation).toHaveAccessibleName('Switch to side-by-side view')
  await expect(orientation).toHaveAccessibleDescription('Horizontal split')
  await expect(tip).toContainText('Switch to side-by-side view')
  const stacked = await orientation.locator('svg').innerHTML()
  await orientation.click()
  await expect(orientation).toHaveAccessibleName('Switch to stacked view')
  await expect(orientation).toHaveAccessibleDescription('Vertical split')
  await expect(tip).toContainText('Switch to stacked view')
  expect(await orientation.locator('svg').innerHTML()).not.toEqual(stacked)
  await page.screenshot({
    path: 'test-results/orientation-toggle.png',
    clip: { x: 1100, y: 755, width: 340, height: 145 },
  })
  await page.keyboard.press('Tab')
  await expect(buttons.last()).toBeFocused()
  await expect(tip).toContainText('Request')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Space')
  await expect(orientation).toHaveAccessibleDescription('Horizontal split')
  expect(await orientation.locator('svg').innerHTML()).toEqual(stacked)
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
})

test('layout switches, resizes, collapses, and persists across reloads', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const req = page.locator('.request')
  const res = page.locator('.response')
  const divider = page.getByRole('separator', { name: 'Resize request and response' })
  await expect(divider).toHaveAttribute('aria-orientation', 'horizontal')
  expect((await req.boundingBox()).y).toBeLessThan((await res.boundingBox()).y)
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  await expect(divider).toHaveAttribute('aria-orientation', 'vertical')
  expect((await req.boundingBox()).x).toBeLessThan((await res.boundingBox()).x)
  expect((await req.boundingBox()).y).toEqual((await res.boundingBox()).y)
  await page.screenshot({ path: 'test-results/side.png' })
  const start = await divider.boundingBox()
  await page.mouse.move(start.x + 3, start.y + 75)
  await page.mouse.down()
  await page.mouse.move(start.x + 75, start.y + 75)
  await page.mouse.up()
  const resized = await req.boundingBox()
  expect(resized.width).toBeGreaterThan(start.x - (await req.boundingBox()).x + 60)
  await page.getByLabel('Collapse response').click()
  expect((await res.boundingBox()).width).toBeLessThan(50)
  await page.getByLabel('Expand response').click()
  await page.reload()
  await expect(divider).toHaveAttribute('aria-orientation', 'vertical')
  expect((await req.boundingBox()).width).toBeCloseTo(resized.width, 0)
  await divider.dblclick()
  await page.setViewportSize({ width: 1100, height: 720 })
  await expect(page.getByText('200 OK')).toBeVisible()
  const tabs = page.locator('.reqTabs')
  expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
  await page.screenshot({ path: 'test-results/side-small.png' })
  await page.getByRole('button', { name: 'Switch to stacked view' }).click()
  await expect(divider).toHaveAttribute('aria-orientation', 'horizontal')
  const h = (await req.boundingBox()).height
  await divider.press('ArrowDown')
  expect((await req.boundingBox()).height).toBeGreaterThan(h)
})

test('side-by-side tabs stay level when response details wrap and either pane gets narrow', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  const request = page.locator('.reqTabs')
  const response = page.locator('.responsebar')
  const metrics = page.locator('.metrics')
  const collapse = page.getByLabel('Collapse response')
  await request.getByText('Scripts').click()
  await response.getByText('Test Results').click()
  const host = await page.locator('.panes').boundingBox()
  const handle = await page.getByRole('separator').boundingBox()
  const y = handle.y + 100
  await page.mouse.move(handle.x + handle.width / 2, y)
  await page.mouse.down()
  for (const width of [760, 665, 540, 380, 210, 860, 700]) {
    await page.mouse.move(host.x + host.width - width, y)
    const left = await request.boundingBox()
    const right = await response.boundingBox()
    expect(right.y).toBe(left.y)
    expect(right.height).toBe(left.height)
    expect(right.x + right.width).toBeLessThanOrEqual((await collapse.boundingBox()).x)
    const activeLeft = request.locator('.active')
    const activeRight = response.locator('.active')
    await expect(activeLeft).toBeInViewport({ ratio: 0.98 })
    await expect(activeRight).toBeInViewport({ ratio: 0.98 })
    const a = await activeLeft.boundingBox()
    const b = await activeRight.boundingBox()
    expect(a.y).toBe(b.y)
    expect(a.height).toBe(b.height)
    const details = await metrics.boundingBox()
    if (width < 500) expect(details.y).toBeGreaterThanOrEqual(right.y + right.height)
    if (width >= 665) expect(details.y + details.height).toBeLessThanOrEqual(right.y + right.height)
  }
  await page.mouse.up()
  await page.locator('.filetab').getByText('Create product').click()
  await expect(response).toHaveText('Response')
  expect((await response.boundingBox()).height).toBe((await request.boundingBox()).height)
})
