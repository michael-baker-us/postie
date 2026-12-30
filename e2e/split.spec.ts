import { visibleBox } from './bounds'
import type { Locator } from '@playwright/test'
import { test, expect } from './test'

for (const vertical of [false, true]) {
  const direction = vertical ? 'vertical' : 'horizontal'
  test(direction + ' request caret collapses and restores the edited pane', async ({ page }) => {
    await page.goto('/')
    await page.locator('.filetab').getByText('Create product').click()
    if (vertical)
      await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
    const divider = page.getByRole('separator', { name: 'Resize request and response' })
    await divider.press(vertical ? 'ArrowLeft' : 'ArrowUp')
    const size = await divider.getAttribute('aria-valuenow')
    const request = page.locator('.request')
    const tabs = request.locator('.reqTabs')
    await tabs.getByText('Body').click()
    const body = request.locator('.cm-content')
    await body.fill('{"name":"Draft"}')
    const caret = request.getByRole('button', { name: 'Collapse request' })
    const row = await visibleBox(tabs)
    const button = await visibleBox(caret)
    expect(button.x).toBeGreaterThanOrEqual(row.x + row.width)
    expect(button.y + button.height).toBeLessThanOrEqual(row.y + row.height)
    await caret.click()
    await expect(tabs).toBeHidden()
    await expect(divider).toHaveAttribute('aria-valuenow', '0')
    await expect(page.getByLabel('Collapse response')).toBeVisible()
    await page.getByLabel('Expand request').click()
    await expect(divider).toHaveAttribute('aria-valuenow', size!)
    await expect(tabs.locator('.active')).toHaveText('Body')
    await expect(body).toHaveText('{"name":"Draft"}')
  })

  test(
    direction + ' split uses the release point even without a final pointer move',
    async ({ page }) => {
      await page.goto('/')
      await expect(page.getByText('200 OK')).toBeVisible()
      if (vertical)
        await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
      const divider = page.getByRole('separator', { name: 'Resize request and response' })
      const panes = await visibleBox(page.locator('.panes'))
      const handle = await visibleBox(divider)
      const move = (fraction: number) =>
        page.mouse.move(
          vertical ? panes.x + panes.width * fraction : handle.x + handle.width / 2,
          vertical ? handle.y + handle.height / 2 : panes.y + panes.height * fraction,
        )
      await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
      await page.mouse.down()
      await move(0.6)
      await expect(divider).toHaveAttribute('aria-valuenow', '60')
      // Simulate a fast release where the browser skips the last intermediate move.
      await page.evaluate(() => {
        window.addEventListener('pointermove', (event) => event.stopPropagation(), {
          capture: true,
          once: true,
        })
      })
      await move(0.7)
      await page.mouse.up()
      await expect(divider).toHaveAttribute('aria-valuenow', '70')
      await page.reload()
      await expect(divider).toHaveAttribute('aria-valuenow', '70')
    },
  )

  test(direction + ' split keeps a drag that starts on the second click', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('200 OK')).toBeVisible()
    if (vertical)
      await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
    const divider = page.getByRole('separator', { name: 'Resize request and response' })
    await divider.click()
    const box = await visibleBox(divider)
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.move(
      box.x + box.width / 2 + (vertical ? 100 : 0),
      box.y + box.height / 2 + (vertical ? 0 : 100),
    )
    await expect(page.locator('.panes')).toHaveClass(/dragging/)
    const preview = await visibleBox(divider)
    await page.mouse.up({ clickCount: 2 })
    expect(await visibleBox(divider)).toEqual(preview)
    await divider.dblclick()
    await expect(divider).not.toHaveAttribute('aria-valuenow', /.+/)
  })

  test(direction + ' split button tracks the divider before release', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('200 OK')).toBeVisible()
    if (vertical)
      await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
    const panes = await visibleBox(page.locator('.panes'))
    const handle = await visibleBox(page.getByRole('separator'))
    const toggle = page.locator('footer .layoutButtons button').last()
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
    if (vertical)
      await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
    const host = page.locator('.panes')
    const divider = page.getByRole('separator', { name: 'Resize request and response' })
    const request = page.locator('.request')
    const response = page.locator('.response')
    const even = page.locator('footer').getByRole('button', { name: 'Split evenly (50/50)' })
    const dimension = vertical ? 'width' : 'height'
    const extent = async (locator: Locator) => (await visibleBox(locator))[dimension]
    const rect = await visibleBox(host)
    async function toggleCollapsed(strip: Locator, percent: number) {
      await even.click()
      await expect(strip).toBeHidden()
      await expect(divider).toHaveAttribute('aria-valuenow', '50')
      const name = 'Restore custom split (' + percent + '/' + (100 - percent) + ')'
      const toggle = page.locator('footer .splitToggle button')
      await expect(toggle).toHaveAccessibleName(name)
      await toggle.click()
      await expect(strip).toBeVisible()
      await expect(divider).toHaveAttribute('aria-valuenow', String(percent))
    }
    async function drag(locator: Locator, fraction: number) {
      const { x, y, width, height } = await visibleBox(locator)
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
    expect(await extent(request)).toBeCloseTo(rect[dimension] * 0.35, 0)
    await drag(divider, 1)
    await expect(responseStrip).toHaveText('Response')
    expect(await extent(response)).toBeLessThan(40)
    await page.screenshot({ path: 'test-results/' + direction + '-response-hidden.png' })
    await drag(responseStrip, 0.6)
    await expect(responseStrip).not.toBeVisible()
    const resized = await extent(request)
    expect(resized).toBeCloseTo(rect[dimension] * 0.6, 0)
    await page.locator('.filetab').getByText('Get all orders').click()
    expect(await extent(request)).toBeCloseTo(resized, 0)
    await divider.press('End')
    await expect(responseStrip).toBeVisible()
    await even.click()
    await expect(responseStrip).not.toBeVisible()
    expect(await extent(request)).toBeCloseTo(await extent(response), 0)
    await page.reload()
    await page.locator('.filetab').getByText('Create product').click()
    await page.locator('footer').getByRole('button', { name: 'Restore custom split (100/0)' }).click()
    await expect(responseStrip).toBeVisible()
    await responseStrip.click()
    expect(await extent(request)).toBeCloseTo(resized, 0)
    await divider.press(vertical ? 'ArrowLeft' : 'ArrowUp')
    const adjusted = await extent(request)
    expect(adjusted).toBeLessThan(resized)
    await even.click()
    await page
      .locator('footer')
      .getByRole('button', { name: /^Restore custom split/ })
      .click()
    expect(await extent(request)).toBeCloseTo(adjusted, 0)
    await expect(divider).toHaveAttribute('aria-orientation', direction)
  })
}

test('a collapsed split can be restored from 50/50 across layouts with no prior custom size', async ({
  page,
}) => {
  await page.goto('/')
  const divider = page.getByRole('separator')
  const toggle = page.locator('footer .splitToggle button')
  await divider.press('End')
  await toggle.click()
  await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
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
  const horizontal = page.locator('footer').getByRole('button', { name: 'Switch to stacked view' })
  const vertical = page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' })
  const ratio = async () => {
    const dimension =
      (await divider.getAttribute('aria-orientation')) === 'vertical' ? 'width' : 'height'
    const req = await visibleBox(page.locator('.request'))
    const res = await visibleBox(page.locator('.response'))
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
  await page.locator('footer').getByRole('button', { name: 'Split evenly (50/50)' }).click()
  await vertical.click()
  expect(await ratio()).toBeCloseTo(50, 2)
  await page.reload()
  await page
    .locator('footer')
    .getByRole('button', { name: /^Restore custom split/ })
    .click()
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
  await page.locator('footer').getByRole('button', { name: 'Restore custom split (63/37)' }).click()
  await expect(divider).toHaveAttribute('aria-valuenow', '63')
})
