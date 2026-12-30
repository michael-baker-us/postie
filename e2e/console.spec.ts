import { visibleBox } from './bounds'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './test'

const toggle = (page: Page) =>
  page.locator('footer').getByRole('button', { name: /^(Show|Hide) console$/ })
const divider = (page: Page) => page.getByRole('separator', { name: 'Resize console' })
const panel = (page: Page) => page.locator('.console')
const height = async (page: Page) => (await visibleBox(panel(page)))?.height

async function dragTo(page: Page, size: number) {
  const handle = await visibleBox(divider(page))
  const footer = await visibleBox(page.locator('footer'))
  const x = handle.x + handle.width / 2
  await page.mouse.move(x, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, footer.y - size, { steps: 8 })
}

test('console button stays highlighted while open and clears when closed', async ({ page }) => {
  await page.goto('/')
  const button = toggle(page)
  const colors = (locator: Locator) =>
    locator.evaluate((el) => {
      const style = getComputedStyle(el)
      return [style.color, style.backgroundColor]
    })
  const idle = await colors(button)
  const keep = page.locator('footer .previewToggle button')
  await keep.click()
  await button.click()
  await page.mouse.move(10, 10)
  expect(await colors(button)).toEqual(await colors(keep))
  expect(await colors(button)).not.toEqual(idle)
  await panel(page).getByLabel('Close console').click()
  expect(await colors(button)).toEqual(idle)
})

test('console follows the pointer, remembers custom height after closing, and resets on double-click', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('200 OK')).toBeVisible()
  await toggle(page).click()
  await expect(panel(page).locator('pre')).toContainText('GET')
  const original = await height(page)
  expect(original).toBeCloseTo(page.viewportSize()!.height * 0.28, 0)
  await dragTo(page, 425)
  expect(await height(page)).toBeCloseTo(425, 0)
  await page.mouse.up()
  const manual = await height(page)
  await toggle(page).click()
  await expect(panel(page)).toHaveCount(0)
  await toggle(page).click()
  expect(await height(page)).toBe(manual)
  await dragTo(page, 10)
  await expect(panel(page)).toContainText('Release to close')
  await page.mouse.up()
  await expect(panel(page)).toHaveCount(0)
  await toggle(page).click()
  expect(await height(page)).toBe(manual)
  await expect(panel(page).locator('pre')).toContainText('GET')
  await panel(page).getByText('Clear', { exact: true }).click()
  await expect(panel(page).locator('pre')).toHaveCount(0)
  await panel(page).getByLabel('Close console').click()
  await page.reload()
  await toggle(page).click()
  expect(await height(page)).toBe(manual)
  await divider(page).dblclick()
  expect(await height(page)).toBe(original)
  await toggle(page).click()
  await toggle(page).click()
  expect(await height(page)).toBe(original)
})

test('console respects window bounds and leaves the vertical editor split intact', async ({ page }) => {
  await page.goto('/')
  await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
  const split = page.getByRole('separator', { name: 'Resize request and response' })
  await split.press('ArrowRight')
  const ratio = (await split.getAttribute('aria-valuenow'))!
  await toggle(page).click()
  await dragTo(page, 850)
  await page.mouse.up()
  const checkBounds = async () => {
    const tabs = await visibleBox(page.locator('.tabstrip'))
    const consoleRect = await visibleBox(panel(page))
    const footer = await visibleBox(page.locator('footer'))
    expect(consoleRect.y).toBeCloseTo(tabs.y + tabs.height, 0)
    expect(consoleRect.y + consoleRect.height).toBeCloseTo(footer.y, 0)
    expect(footer.y + footer.height).toBe(page.viewportSize()!.height)
  }
  // ResizeObserver and React can settle across separate animation frames.
  await expect(checkBounds).toPass({ timeout: 5000 })
  const max = await height(page)
  await page.setViewportSize({ width: 1080, height: 580 })
  await expect(checkBounds).toPass({ timeout: 5000 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect.poll(() => height(page)).toBe(max)
  await divider(page).press('ArrowDown')
  expect(await height(page)).toBe(max - 24)
  await divider(page).press('Enter')
  const reset = await height(page)
  await divider(page).press('ArrowUp')
  expect(await height(page)).toBe(reset + 24)
  await expect(split).toHaveAttribute('aria-valuenow', ratio)
  await page.screenshot({ path: 'test-results/console-panel.png' })
  await divider(page).press('End')
  expect(await height(page)).toBe(max)
  await divider(page).press('Home')
  await expect(panel(page)).toHaveCount(0)
  await expect(split).toHaveAttribute('aria-valuenow', ratio)
})
