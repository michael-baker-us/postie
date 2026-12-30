import { visibleBox } from './bounds'
import { test, expect } from './test'

test('response tools share footer styling and show live wrap state in a narrow window', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 720 })
  await page.goto('/')
  const tip = page.getByRole('tooltip')
  const style = () =>
    tip.evaluate((el) => {
      const css = getComputedStyle(el)
      return [css.backgroundColor, css.border, css.borderRadius, css.padding, css.boxShadow, css.font]
    })
  await page.locator('footer').getByLabel('Keep tabs open').hover()
  const footerStyle = await style()
  const wrap = page.getByRole('button', { name: 'Wrap lines' })
  await wrap.hover()
  await expect(tip).toContainText('Wrap lines · On')
  expect(await style()).toEqual(footerStyle)
  const box = await visibleBox(tip)
  expect(box.x + box.width).toBeLessThan(760)
  expect(box.y + box.height).toBeLessThan((await visibleBox(wrap)).y)
  await page.screenshot({
    path: 'test-results/wrap-tip.png',
    clip: { x: 390, y: box.y - 10, width: 370, height: 150 },
  })
  await wrap.click()
  await expect(tip).toContainText('Wrap lines · Off')
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(tip).toHaveText('Copy response')
  await page.keyboard.press('Tab')
  await expect(tip).toContainText('Search response')
  await expect(tip.locator('kbd')).toHaveText(/^(⌘|Ctrl\+)F$/)
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Find in response')).toBeFocused()
  await expect(tip).toHaveCount(0)
})

test('header and editor tools show shortcuts and dismiss on click', async ({ page }) => {
  await page.goto('/')
  const tip = page.getByRole('tooltip')
  await page.getByLabel('Toggle theme').click()
  const settings = page.locator('header').getByLabel('Settings')
  await settings.hover()
  await expect(tip.locator('strong')).toHaveText('Settings')
  await expect(tip.locator('kbd')).toHaveText(/^(⌘|Ctrl\+),$/)
  const box = await visibleBox(tip)
  const button = await visibleBox(settings)
  expect(box.y).toBeGreaterThan(button.y + button.height)
  expect(box.x + box.width).toBeLessThan(1440)
  await page.screenshot({
    path: 'test-results/settings-tip.png',
    clip: { x: 1080, y: 0, width: 360, height: 135 },
  })
  await settings.click()
  await expect(tip).toHaveCount(0)
  const close = page.getByRole('dialog').getByLabel('Close')
  await close.hover()
  await expect(tip).toHaveText('Close')
  await close.click()
  await settings.press('Enter')
  await expect(close).toBeVisible()
  await expect(tip).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Send', exact: true }).hover()
  await expect(tip.locator('kbd')).toHaveText(/^(⌘|Ctrl\+)Enter$/)
  await page.mouse.move(1, 1)
  await expect(tip).toHaveCount(0)
})

test('hover hints wait half a second and cancel when leaving or pressing Escape', async ({ page }) => {
  const start = Date.now()
  await page.clock.install({ time: start })
  await page.goto('/')
  const settings = page.locator('header').getByLabel('Settings')
  const sidebar = page.locator('footer').getByLabel('Collapse sidebar')
  const split = page.locator('footer .splitToggle')
  const tip = page.getByRole('tooltip')
  await expect(settings).toBeVisible()
  await page.clock.pauseAt(start + 60000)
  for (const [button, text] of [
    [settings, 'Settings'],
    [sidebar, 'Collapse sidebar'],
    [page.locator('footer').getByLabel('Keep tabs open'), 'Keep tabs open'],
    [split, 'Request'],
  ] as const) {
    await button.hover()
    await page.clock.fastForward(499)
    await expect(tip).toHaveCount(0)
    await page.clock.fastForward(1)
    await expect(tip).toContainText(text)
  }
  await settings.hover()
  await page.clock.fastForward(350)
  await sidebar.hover()
  await page.clock.fastForward(350)
  await expect(tip).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.clock.fastForward(500)
  await expect(tip).toHaveCount(0)
  await split.hover()
  await page.mouse.move(1, 1)
  await page.clock.fastForward(500)
  await expect(tip).toHaveCount(0)
  const url = page.getByLabel('Request URL')
  await url.fill('{{baseUrl}}/orders')
  await url.hover({ position: { x: 30, y: 15 } })
  await page.clock.fastForward(499)
  await expect(tip).toHaveCount(0)
  await page.clock.fastForward(1)
  await expect(tip).toContainText('Environment')
  await page.mouse.move(1, 1)
  await page.clock.fastForward(200)
  await sidebar.focus()
  await page.keyboard.press('Tab')
  await expect(tip).toContainText('Custom view')
})
