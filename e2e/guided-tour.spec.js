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
  await expect(card).toContainText('Build the request')
  await page.setViewportSize({ width: 960, height: 520 })
  await expect
    .poll(async () => {
      const box = await page.locator('.address').boundingBox()
      const ring = await page.locator('.tourRing').boundingBox()
      return Math.abs(box.x - ring.x - 4) + Math.abs(box.width - ring.width + 8)
    })
    .toBeLessThan(2)
  await card.press('ArrowLeft')
  await card.getByText('All steps').click()
  await page.keyboard.press('Escape')
  await card.getByText('All steps').click()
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
  await expect(card).toContainText('Send a request')
  await card.getByText('Next').click()
  await expect(card).toContainText('Check your variables')
  await card.getByRole('button', { name: 'Previous step' }).click()
  await expect(card).toContainText('Send a request')
  await page.setViewportSize({ width: 1024, height: 360 })
  await expect(card).toBeInViewport({ ratio: 0.99 })
  await expect
    .poll(async () => {
      const panel = await card.boundingBox()
      const send = await page.locator('.sendbar .send').boundingBox()
      return panel.x + panel.width < send.x
    })
    .toBe(true)
  await card.getByRole('button', { name: 'Close tour' }).click()
  await expect(page.getByLabel('Request URL')).toHaveValue('')
})
