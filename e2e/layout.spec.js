import { choose } from './dropdown'
import { test, expect } from '@playwright/test'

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

test('Pretty and Raw wrap long response values by default and share the wrap toggle', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.locator('.request').getByRole('button', { name: 'Body', exact: true }).click()
  await page.locator('.bodyeditor .cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  const name = 'product'.repeat(80)
  await page.keyboard.insertText(JSON.stringify({ name }))
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const response = page.locator('.response')
  const wrap = response.getByLabel('Wrap lines')
  const overflows = () =>
    response.locator('.cm-scroller').evaluate((el) => el.scrollWidth > el.clientWidth)
  for (const mode of ['Pretty', 'Raw']) {
    await response.getByRole('button', { name: mode, exact: true }).click()
    await expect(response.locator('.cm-content')).toContainText(name)
    await expect(wrap).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(overflows).toBe(false)
  }
  await wrap.click()
  await expect.poll(overflows).toBe(true)
  await response.getByRole('button', { name: 'Pretty', exact: true }).click()
  await expect(wrap).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(overflows).toBe(true)
})

test('header columns stay aligned while resizing the request pane', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page
    .locator('.request')
    .getByRole('button', { name: /Headers/ })
    .click()
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  const table = page.locator('.request .gridtable')
  await expect(table.locator('.generated')).toContainText('Content-Type')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.locator('.responsebar').getByText('Headers').click()
  const values = page.locator('.response .headerlist > div > span')
  await expect(values.first()).toBeVisible()
  await table.getByLabel('Key 1', { exact: true }).fill('X-Example-Header')
  await table.getByLabel('Value 1', { exact: true }).fill('{{baseUrl}}/products')
  const rows = table.locator('.gridrow')
  await expect(rows).toHaveCount(4)
  const panes = await page.locator('.panes').boundingBox()
  const handle = await page.getByRole('separator').boundingBox()
  const y = handle.y + handle.height / 2
  await page.mouse.move(handle.x + handle.width / 2, y)
  await page.mouse.down()
  for (const width of [780, 635, 550, 430, 345, 700]) {
    await page.mouse.move(panes.x + width, y)
    const columns = await rows.evaluateAll((rows) =>
      rows.map((row) => Array.from(row.children, (cell) => cell.getBoundingClientRect().left)),
    )
    for (const row of columns.slice(1)) expect(row, 'Pane width ' + width).toEqual(columns[0])
    const starts = await values.evaluateAll((cells) =>
      cells.map((cell) => cell.getBoundingClientRect().left),
    )
    expect(new Set(starts).size).toBe(1)
  }
  await page.mouse.up()
})

test('Headers follows the body format and preserves manual Content-Type overrides', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  const request = page.locator('.request')
  const body = () => request.getByRole('button', { name: 'Body', exact: true }).click()
  const headers = () => request.getByRole('button', { name: /Headers/ }).click()
  await body()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('201 Created')).toBeVisible()
  await page.screenshot({ path: 'test-results/body-side.png' })
  await choose(page.getByLabel('Body format'), 'CSV')
  const editor = request.locator('.bodyeditor .cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('id,name\n1,Jo')
  await expect(request.locator('.bodyeditor')).not.toContainText('Content-Type')
  await headers()
  await expect(request.locator('.generated')).toContainText('text/csv')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toContainText('text/csv')
  await expect(page.locator('.response .cm-content')).toContainText('1,Jo')
  await body()
  await choose(page.getByLabel('Body format'), 'XML')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toContainText('application/xml')
  await page.getByLabel('Generate code').click()
  await expect(page.getByRole('dialog').locator('pre')).toContainText('Content-Type: application/xml')
  await page.getByRole('dialog').getByLabel('Close').click()
  await headers()
  await expect(request.locator('.generated')).toContainText('application/xml')
  await page.screenshot({ path: 'test-results/headers-side.png' })
  await request.getByLabel('Key 2', { exact: true }).fill('content-type')
  await request.getByLabel('Value 2', { exact: true }).fill('application/custom')
  await body()
  await choose(page.getByLabel('Body format'), 'HTML')
  await expect(request.locator('.bodyeditor')).not.toContainText('Content-Type')
  await headers()
  await expect(request.locator('.generated')).toHaveCount(0)
  await expect(request.getByLabel('Value 2', { exact: true })).toHaveValue('application/custom')
  await request.getByLabel('Enable content-type', { exact: true }).uncheck()
  await expect(request.locator('.generated')).toContainText('text/html')
  await body()
  await request.getByText('form-data', { exact: true }).click()
  await headers()
  await expect(request.locator('.generated')).toContainText('multipart/form-data')
  const automatic = request.getByLabel('Enable automatic Content-Type')
  await automatic.uncheck()
  await body()
  await request.getByText('x-www-form-urlencoded').click()
  await headers()
  await expect(automatic).not.toBeChecked()
  await automatic.check()
  await expect(request.locator('.generated')).toContainText('application/x-www-form-urlencoded')
  await body()
  await request.getByText('none', { exact: true }).click()
  await headers()
  await expect(request.locator('.generated')).toHaveCount(0)
})

for (const vertical of [false, true]) {
  const direction = vertical ? 'vertical' : 'horizontal'
  test(direction + ' split button tracks the divider before release', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('200 OK')).toBeVisible()
    if (vertical) await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
    const panes = await page.locator('.panes').boundingBox()
    const handle = await page.getByRole('separator').boundingBox()
    const toggle = page.locator('.layoutButtons button').last()
    const tip = page.getByRole('tooltip')
    const iconWidth = async () => Number(await toggle.locator('rect').first().getAttribute('width'))
    const saved = () => page.evaluate(() => localStorage.getItem('postie.split'))
    const before = await saved()
    const x = handle.x + handle.width / 2
    const y = handle.y + handle.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (const percent of [0, 30, 50, 100, 72]) {
      await page.mouse.move(
        vertical ? panes.x + (panes.width * percent) / 100 : x,
        vertical ? y : panes.y + (panes.height * percent) / 100,
      )
      await expect(tip).toBeVisible()
      await expect(tip.locator('span')).toHaveText([
        'Request ' + percent + '%',
        'Response ' + (100 - percent) + '%',
      ])
      await expect(tip.locator('.splitAction')).toHaveCount(0)
      if (percent === 0) expect(await iconWidth()).toBe(1)
      else if (percent === 100) expect(await iconWidth()).toBe(11)
      else expect(await iconWidth()).toBeCloseTo((12 * percent) / 100, 1)
      if (percent !== 50) await expect(toggle).toHaveAccessibleName('Split evenly (50/50)')
      else if (vertical) await expect(toggle).toBeDisabled()
      else await expect(toggle).toHaveAccessibleName('Restore default split')
      expect(await saved()).toBe(before)
    }
    await page.screenshot({
      path: 'test-results/' + direction + '-drag.png',
      clip: { x: 1100, y: 755, width: 340, height: 145 },
    })
    const width = await iconWidth()
    await page.mouse.up()
    await expect(tip).toBeHidden()
    expect(await iconWidth()).toBe(width)
    await toggle.click()
    await expect(toggle).toHaveAccessibleName('Restore custom split (72/28)')
    await expect(tip).toContainText('Request 50%')
    await expect(tip).toContainText('Restore custom split (72/28)')
    expect(await iconWidth()).toBe(6)
    await toggle.click()
    await page.mouse.move(10, 10)
    await expect(tip).toContainText('Request 72%')
    await expect(tip).toContainText('Split evenly (50/50)')
    expect(await iconWidth()).toBe(width)
    await expect(tip).toBeHidden()
  })

  test(direction + ' split collapses both ways and restores from a labeled strip', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('200 OK')).toBeVisible()
    if (vertical) await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
    const host = page.locator('.panes')
    const divider = page.getByRole('separator', { name: 'Resize request and response' })
    const request = page.locator('.request')
    const response = page.locator('.response')
    const even = page.getByRole('button', { name: 'Split evenly (50/50)' })
    const dimension = vertical ? 'width' : 'height'
    const extent = async (locator) => (await locator.boundingBox())[dimension]
    const rect = await host.boundingBox()
    async function toggleCollapsed(strip, percent) {
      await even.click()
      await expect(strip).toBeHidden()
      await expect(divider).toHaveAttribute('aria-valuenow', '50')
      const name = 'Restore custom split (' + percent + '/' + (100 - percent) + ')'
      const toggle = page.locator('.splitToggle button')
      await expect(toggle).toHaveAccessibleName(name)
      await toggle.click()
      await expect(strip).toBeVisible()
      await expect(divider).toHaveAttribute('aria-valuenow', String(percent))
    }
    async function drag(locator, fraction) {
      const { x, y, width, height } = await locator.boundingBox()
      const start = { x: x + width / 2, y: y + height / 2 }
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      await page.mouse.move(
        vertical ? rect.x + fraction * rect.width : start.x,
        vertical ? start.y : rect.y + fraction * rect.height,
        { steps: 12 },
      )
      await page.mouse.up()
    }
    await drag(divider, 0.67)
    const saved = await extent(request)
    expect(saved).toBeCloseTo(rect[dimension] * 0.67, -1)
    await drag(divider, 1)
    const responseStrip = page.getByLabel('Expand response')
    await toggleCollapsed(responseStrip, 100)
    await responseStrip.click()
    expect(await extent(request)).toBeCloseTo(saved, 0)
    await drag(divider, 0)
    const requestStrip = page.getByLabel('Expand request')
    await toggleCollapsed(requestStrip, 0)
    await expect(requestStrip).toHaveText('Request')
    await expect(request.locator('.reqTabs')).not.toBeVisible()
    expect(await extent(request)).toBeLessThan(40)
    await page.screenshot({ path: 'test-results/' + direction + '-request-hidden.png' })
    await page.locator('.filetab').getByText('Create product').click()
    await expect(requestStrip).toBeVisible()
    await page.reload()
    await expect(requestStrip).toBeVisible()
    await requestStrip.click()
    expect(await extent(request)).toBeCloseTo(saved, 0)
    await drag(divider, 0)
    await drag(requestStrip, 0.35)
    expect(await extent(request)).toBeGreaterThan(rect[dimension] * 0.3)
    expect(await extent(request)).toBeLessThan(rect[dimension] * 0.4)
    await drag(divider, 1)
    await expect(responseStrip).toHaveText('Response')
    expect(await extent(response)).toBeLessThan(40)
    await page.screenshot({ path: 'test-results/' + direction + '-response-hidden.png' })
    await drag(responseStrip, 0.6)
    await expect(responseStrip).not.toBeVisible()
    const resized = await extent(request)
    await page.locator('.filetab').getByText('Get all orders').click()
    expect(await extent(request)).toBeCloseTo(resized, 0)
    await divider.press('End')
    await expect(responseStrip).toBeVisible()
    await even.click()
    await expect(responseStrip).not.toBeVisible()
    expect(await extent(request)).toBeCloseTo(await extent(response), 0)
    await page.reload()
    await page.locator('.filetab').getByText('Create product').click()
    await page.getByRole('button', { name: 'Restore custom split (100/0)' }).click()
    await expect(responseStrip).toBeVisible()
    await responseStrip.click()
    expect(await extent(request)).toBeCloseTo(resized, 0)
    await divider.press(vertical ? 'ArrowLeft' : 'ArrowUp')
    const adjusted = await extent(request)
    expect(adjusted).toBeLessThan(resized)
    await even.click()
    await page.getByRole('button', { name: /^Restore custom split/ }).click()
    expect(await extent(request)).toBeCloseTo(adjusted, 0)
    await expect(divider).toHaveAttribute('aria-orientation', direction)
  })
}

test('a collapsed split can be restored from 50/50 across layouts with no prior custom size', async ({
  page,
}) => {
  await page.goto('/')
  const divider = page.getByRole('separator')
  const toggle = page.locator('.splitToggle button')
  await divider.press('End')
  await toggle.click()
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  await expect(toggle).toHaveAccessibleName('Restore custom split (100/0)')
  await toggle.click()
  await expect(page.getByLabel('Expand response')).toBeVisible()
  await toggle.click()
  await divider.press('Home')
  await toggle.click()
  await expect(toggle).toHaveAccessibleName('Restore custom split (0/100)')
  await toggle.click()
  await page.getByLabel('Expand request').click()
  await expect(divider).toHaveAttribute('aria-valuenow', '50')
})

test('switching layouts keeps the live ratio, collapsed pane and last custom split', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1160, height: 700 })
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const divider = page.getByRole('separator', { name: 'Resize request and response' })
  const horizontal = page.getByRole('button', { name: 'Switch to stacked view' })
  const vertical = page.getByRole('button', { name: 'Switch to side-by-side view' })
  const ratio = async () => {
    const dimension =
      (await divider.getAttribute('aria-orientation')) === 'vertical' ? 'width' : 'height'
    const req = await page.locator('.request').boundingBox()
    const res = await page.locator('.response').boundingBox()
    return (100 * req[dimension]) / (req[dimension] + res[dimension])
  }

  // Stacked defaults depend on window height.
  const initial = await ratio()
  await vertical.click()
  expect(await ratio()).toBeCloseTo(initial, 2)
  await divider.press('ArrowRight')
  const custom = await ratio()
  expect(custom).toBeGreaterThan(initial)
  await horizontal.click()
  expect(await ratio()).toBeCloseTo(custom, 2)
  await page.getByRole('button', { name: 'Split evenly (50/50)' }).click()
  await vertical.click()
  expect(await ratio()).toBeCloseTo(50, 2)
  await page.reload()
  await page.getByRole('button', { name: /^Restore custom split/ }).click()
  expect(await ratio()).toBeCloseTo(custom, 2)

  await divider.press('Home')
  await horizontal.click()
  await page.getByLabel('Expand request').click()
  expect(await ratio()).toBeCloseTo(custom, 2)
  await divider.press('ArrowDown')
  const adjusted = await ratio()
  await divider.press('End')
  await vertical.click()
  await page.getByLabel('Expand response').click()
  expect(await ratio()).toBeCloseTo(adjusted, 2)
  await divider.dblclick()
  await horizontal.click()
  expect(await ratio()).toBeCloseTo(50, 2)
})

test('the active legacy split carries over when switching in Settings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('postie.sideBySide', 'true')
    localStorage.setItem(
      'postie.splitSizes',
      JSON.stringify({
        horizontal: 28,
        vertical: 50,
        manual: { horizontal: 28, vertical: 63 },
      }),
    )
  })
  await page.goto('/')
  const divider = page.getByRole('separator')
  await expect(divider).toHaveAttribute('aria-orientation', 'vertical')
  await page.locator('header').getByLabel('Settings', { exact: true }).click()
  await page.getByLabel('Two-pane view (side by side)').uncheck()
  await page.keyboard.press('Escape')
  await expect(divider).toHaveAttribute('aria-orientation', 'horizontal')
  await expect(divider).toHaveAttribute('aria-valuenow', '50')
  await page.getByRole('button', { name: 'Restore custom split (63/37)' }).click()
  await expect(divider).toHaveAttribute('aria-valuenow', '63')
})

test('split tooltip sits above the button on hover and keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 640 })
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const tip = page.getByRole('tooltip')
  const toggle = page.getByRole('button', { name: 'Split evenly (50/50)' })
  await expect(tip).toBeHidden()
  await toggle.hover()
  await expect(tip).toBeVisible()
  await expect(toggle).toHaveAccessibleDescription(/Request \d+%.*Response \d+%/)
  const box = await toggle.boundingBox()
  const popup = await tip.boundingBox()
  expect(popup.x + popup.width / 2).toBeCloseTo(box.x + box.width / 2, 0)
  expect(popup.y + popup.height).toBeLessThan(box.y)
  expect(popup.x + popup.width).toBeLessThan(760)
  await page.mouse.move(10, 10)
  await expect(tip).toBeHidden()
  const vertical = page.getByRole('button', { name: 'Switch to side-by-side view' })
  await vertical.focus()
  await page.keyboard.press('Tab')
  await expect(tip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await expect(toggle).toBeFocused()
  await page.getByRole('separator').press('End')
  await toggle.hover()
  await expect(tip).toContainText('Request 100%')
  await page.screenshot({
    path: 'test-results/split-hover.png',
    clip: { x: 420, y: 495, width: 340, height: 145 },
  })
  await vertical.click()
  await expect(page.getByLabel('Expand response')).toBeVisible()
  await page.getByRole('separator').press('Enter')
  await page.locator('.splitToggle').hover()
  await expect(tip).toContainText('Drag the divider to set a custom split')
})

test('footer tooltips follow the sidebar state and stay inside both edges of the window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 640 })
  await page.goto('/')
  const footer = page.locator('footer')
  const sidebar = footer.getByRole('button', {
    name: /^((Collapse|Expand) sidebar|Hide navigation rail)$/,
  })
  const consoleButton = footer.getByRole('button', { name: /^(Show|Hide) console$/ })
  const local = footer.getByRole('button', { name: 'Local only' })
  const shortcuts = footer.getByRole('button', { name: 'Keyboard shortcuts' })
  const tip = page.getByRole('tooltip')
  async function checkTip(button, label) {
    await expect(tip.locator('strong')).toHaveText(label)
    await expect(tip.locator('kbd')).toBeVisible()
    const box = await button.boundingBox()
    const popup = await tip.boundingBox()
    expect(popup.y + popup.height).toBeLessThan(box.y)
    expect(popup.x).toBeGreaterThanOrEqual(0)
    expect(popup.x + popup.width).toBeLessThanOrEqual(760)
  }
  await sidebar.hover()
  await checkTip(sidebar, 'Collapse sidebar')
  await page.screenshot({
    path: 'test-results/footer-sidebar.png',
    clip: { x: 0, y: 520, width: 760, height: 120 },
  })
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await sidebar.click()
  await checkTip(sidebar, 'Hide navigation rail')
  await expect(page.locator('aside')).toBeHidden()
  await expect(page.locator('nav')).toBeVisible()
  await expect(sidebar).toHaveClass(/active/)
  await sidebar.click()
  await checkTip(sidebar, 'Expand sidebar')
  await expect(page.locator('nav')).toBeHidden()
  await expect(sidebar).toHaveClass(/active/)
  expect((await page.locator('main').boundingBox()).x).toBe(0)
  await sidebar.press('Enter')
  await checkTip(sidebar, 'Collapse sidebar')
  await expect(sidebar).not.toHaveClass(/active/)
  await page.mouse.move(20, 20)
  await expect(tip).toHaveCount(0)
  await expect(consoleButton).toHaveText('')
  await consoleButton.hover()
  await checkTip(consoleButton, 'Show console')
  await consoleButton.click()
  await checkTip(consoleButton, 'Hide console')
  await expect(page.getByText('Postie Console')).toBeVisible()
  await page.screenshot({
    path: 'test-results/footer-console.png',
    clip: { x: 0, y: 440, width: 760, height: 200 },
  })
  await consoleButton.press('Enter')
  await expect(page.locator('.console')).toHaveCount(0)
  await expect(local).toHaveText('')
  await local.hover()
  await checkTip(local, 'Local only')
  await page.screenshot({
    path: 'test-results/footer-local.png',
    clip: { x: 0, y: 520, width: 760, height: 120 },
  })
  await local.click()
  await expect(page.getByRole('dialog', { name: 'Local workspace' })).toBeVisible()
  await expect(tip).toHaveCount(0)
  await page.keyboard.press('Escape')
  await shortcuts.hover()
  await checkTip(shortcuts, 'Keyboard shortcuts')
  await page.screenshot({
    path: 'test-results/footer-shortcuts.png',
    clip: { x: 0, y: 520, width: 760, height: 120 },
  })
  await page.mouse.move(20, 20)
  await expect(tip).toHaveCount(0)
  await shortcuts.focus()
  await checkTip(shortcuts, 'Keyboard shortcuts')
  await shortcuts.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible()
  await expect(tip).toHaveCount(0)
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
