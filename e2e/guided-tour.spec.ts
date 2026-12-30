import { visibleBox } from './bounds'
import { test, expect } from './test'

test('the guide follows the real controls, pauses for dialogs and leaves drafts alone', async ({
  page,
}) => {
  await page.goto('/')
  const url = page.getByLabel('Request URL')
  const draft = '{{baseUrl}}/orders?limit=2'
  await url.fill(draft)
  const start = page.getByRole('button', { name: 'Guided tour' })
  const card = page.getByRole('dialog', { name: 'Postie tour' })
  await start.click()
  await expect(card).toContainText('Find a request')
  await page.locator('header .search').click()
  await expect(card).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  await card.press('ArrowRight')
  await expect(card).toContainText('Create a new request')
  await card.press('ArrowRight')
  await expect(card).toContainText('Build the request')
  await page.setViewportSize({ width: 960, height: 520 })
  await expect
    .poll(async () => {
      const box = await visibleBox(page.locator('.address'))
      const ring = await visibleBox(page.locator('.tourRing'))
      return Math.abs(box.x - ring.x - 4) + Math.abs(box.width - ring.width + 8)
    })
    .toBeLessThan(2)
  await card.press('ArrowLeft')
  await card.getByRole('button', { name: 'All steps' }).click()
  await page.keyboard.press('Escape')
  await card.getByRole('button', { name: 'All steps' }).click()
  await card.getByText('Choose your theme').click()
  await card.getByText('Finish').click()
  await expect(start).toBeFocused()
  await expect(url).toHaveValue(draft)
  await start.click()
  await page.keyboard.press('Escape')
  await expect(card).toBeHidden()
})

test('the guide skips unavailable controls without sending a request', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New request', exact: true }).click()
  await page.getByRole('button', { name: 'Guided tour' }).click()
  const card = page.locator('.tourCard')
  await card.getByText('Next').click()
  await card.getByText('Next').click()
  await card.getByText('Next').click()
  await expect(card).toContainText('Send a request')
  await page.getByRole('button', { name: 'Send options' }).click()
  await page.getByRole('button', { name: 'Send and Download' }).click({ trial: true })
  await page.locator('.dismiss').click({ position: { x: 5, y: 5 } })
  await card.getByText('Next').click()
  await expect(card).toContainText('Save a request')
  await card.getByRole('button', { name: 'Previous step' }).click()
  await expect(card).toContainText('Send a request')
  await page.setViewportSize({ width: 1024, height: 360 })
  await expect(card).toBeInViewport({ ratio: 0.99 })
  await expect
    .poll(async () => {
      const panel = await visibleBox(card)
      const send = await visibleBox(page.locator('.sendbar .send'))
      return panel.x + panel.width < send.x
    })
    .toBe(true)
  await card.getByRole('button', { name: 'Close tour' }).click()
  await expect(page.getByLabel('Request URL')).toHaveValue('')
})

test('footer hints and the live split ratio stay above the guide', async ({ page }) => {
  await page.goto('/#tour')
  const card = page.locator('.tourCard')
  await card.getByRole('button', { name: 'All steps' }).click()
  await card.getByText('Group open tabs').click()

  async function checkTip(selector: string) {
    const tip = page.locator(selector)
    await expect(tip).toBeVisible()
    // Tooltips normally ignore pointer events. Hit-test their painted layer without moving the mouse.
    expect(
      await tip.evaluate((el) => {
        const rect = el.getBoundingClientRect()
        el.style.pointerEvents = 'auto'
        const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        el.style.removeProperty('pointer-events')
        return el.contains(top)
      }),
    ).toBe(true)
  }

  await page.locator('footer .tabGrouping button').hover()
  await checkTip('#sidebar-tip')
  await card.getByText('Next').click()
  await card.getByText('Next').click()
  await page.locator('footer .orientationToggle').hover()
  await checkTip('#split-orientation')
  await card.getByText('Next').click()
  await page.locator('footer .splitToggle').hover()
  await checkTip('#split-ratio')
  const panel = await visibleBox(card)
  expect(panel.y + panel.height).toBeLessThan((await visibleBox(page.locator('#split-ratio'))).y)

  const divider = await visibleBox(page.getByRole('separator'))
  const panes = await visibleBox(page.locator('.panes'))
  const x = divider.x + divider.width / 2
  await page.mouse.move(x, divider.y + divider.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, panes.y + panes.height * 0.65)
  await expect(page.locator('#split-ratio')).toContainText('Request 65%')
  await checkTip('#split-ratio')
  await page.mouse.up()

  // With too little height for a gap the hint still paints on top of the card.
  await page.setViewportSize({ width: 1024, height: 280 })
  await page.locator('footer .splitToggle').hover()
  await checkTip('#split-ratio')
  await expect(card).toBeInViewport({ ratio: 0.99 })
})

test('the guide tracks individual footer buttons and the current tab preference', async ({ page }) => {
  await page.goto('/#tour')
  const card = page.locator('.tourCard')
  await card.getByRole('button', { name: 'All steps' }).click()
  await card.getByText('Show or hide the sidebar').click()
  for (const name of [
    'sidebar',
    'view',
    'preview',
    'sharing',
    'grouping',
    'console',
    'orientation',
    'ratio',
    'workspace',
    'shortcuts',
    'fonts',
    'size',
  ]) {
    const control = page.locator(`footer [data-footer="${name}"]`)
    const box = await visibleBox(control)
    const ring = await visibleBox(page.locator('.tourRing'))
    expect(ring.x).toBeCloseTo(box.x - 4, 0)
    expect(ring.width).toBeCloseTo(box.width + 8, 0)
    await expect(card.locator('kbd')).toBeVisible()
    if (name === 'preview' || name === 'sharing') {
      await expect(card).toContainText('Off ·')
      await control.click()
      await expect(card).toContainText('On ·')
      await control.click()
    }
    await card.getByText('Next').click()
  }
  await expect(card).toContainText('Choose your theme')
})

test('the guide reveals hidden controls and follows the environment editor', async ({ page }) => {
  await page.goto('/#tour')
  const card = page.locator('.tourCard')
  async function jump(title: string) {
    await card.getByRole('button', { name: 'All steps' }).click()
    await card.getByText(title).click()
  }
  await jump('Edit an environment')
  await page.getByRole('navigation').getByText('Environments').click()
  await page.locator('aside .tree').getByText('Development').click()
  await expect(card).toContainText('blank row')
  await card.getByText('Back to request').click()
  await expect(page.getByLabel('Request URL')).toHaveValue(/products/)
  await expect(page.locator('nav [data-section="Collections"]')).toHaveAttribute('aria-current', 'true')
  await page.locator('nav [data-section="Environments"]').click()
  await jump('Cycle the collection tree')
  await card.getByText('Show collections').click()
  await expect(page.locator('footer .collectionView')).toBeVisible()
  await page.locator('[data-footer="sidebar"]').click()
  await card.getByText('Next').click()
  await card.getByText('Expand sidebar').click()
  await expect(page.locator('.previewToggle')).toBeVisible()
  await jump('Select an environment')
  await page.locator('.environment button').first().click()
  await page.getByRole('button', { name: 'No environment', exact: true }).click()
  await card.getByText('Next').click()
  await card.getByText('New environment').click()
  const dialog = page.getByRole('dialog', { name: 'New environment' })
  await expect(dialog.getByLabel('Name')).toBeVisible()
  await dialog.getByText('Cancel').click()
  await expect(card).toContainText('Edit an environment')
})
