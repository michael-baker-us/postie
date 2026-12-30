import { visibleBox } from './bounds'
import type { Locator } from '@playwright/test'
import { test, expect } from './test'

test('split tooltip sits above the button on hover and keyboard focus', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 640 })
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  const tip = page.getByRole('tooltip')
  const toggle = page.locator('footer').getByRole('button', { name: 'Split evenly (50/50)' })
  await expect(tip).toBeHidden()
  await toggle.hover()
  await expect(tip).toBeVisible()
  await expect(toggle).toHaveAccessibleDescription(/Request \d+%.*Response \d+%/)
  const box = await visibleBox(toggle)
  const popup = await visibleBox(tip)
  expect(popup.x + popup.width / 2).toBeCloseTo(box.x + box.width / 2, 0)
  expect(popup.y + popup.height).toBeLessThan(box.y)
  expect(popup.x + popup.width).toBeLessThan(760)
  await page.mouse.move(10, 10)
  await expect(tip).toBeHidden()
  const vertical = page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' })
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
  await page.locator('footer .splitToggle').hover()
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
  async function checkTip(button: Locator, label: string) {
    await expect(tip.locator('strong')).toHaveText(label)
    await expect(tip.locator('kbd')).toBeVisible()
    const box = await visibleBox(button)
    const popup = await visibleBox(tip)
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
  expect((await visibleBox(page.locator('main'))).x).toBe(0)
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
