import { visibleBox } from './bounds'
import { expect, test } from './test'

test('the tour changes demos in place by button, keyboard, swipe and thumbnail', async ({ page }) => {
  const documents: string[] = []
  page.on('request', (request) => {
    if (request.isNavigationRequest()) documents.push(request.url())
  })
  await page.goto('/tour/#themes')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const heading = page.getByRole('heading')
  await expect(heading).toHaveText('Preview themes')
  await button('Next demo').click()
  await expect(heading).toHaveText('Switch to side by side')
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(/#themes$/)
  await button('Previous demo').click()
  await expect(heading).toHaveText('Adjust the interface size')

  await page.setViewportSize({ width: 390, height: 820 })
  const { x, y } = await visibleBox(page.locator('#stage'))
  await page.mouse.move(x + 240, y + 100)
  await page.mouse.down()
  await page.mouse.move(x + 80, y + 100)
  await page.mouse.up()
  await expect(heading).toHaveText('Preview themes')
  await button('All demos').click()
  await button('Compare responses').click()
  await expect(page).toHaveURL(/#compare$/)
  await expect(page.locator('#stage img')).toHaveCount(1)
  await expect(page.locator('#slides [aria-current]')).toBeInViewport()
  await expect(page.locator('#stage img')).toHaveJSProperty('naturalWidth', 864)
  expect(documents).toHaveLength(1)
})

test('reduced motion starts on a still and allows playback and replay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/tour/#capture')
  const demo = page.locator('#stage img')
  await expect(demo).toHaveAttribute('src', 'media/capture.png')
  await page.getByText('Play demo').click()
  await expect(demo).toHaveAttribute('src', /capture\.gif/)
  const src = (await demo.getAttribute('src'))!
  await page.getByText('Replay').click()
  await expect(demo).not.toHaveAttribute('src', src)
  await page.getByText('Show still').click()
  await page.keyboard.press('ArrowRight')
  await expect(demo).toHaveAttribute('src', 'media/environment.png')
})

test('the overview groups related demos in playback order', async ({ page }) => {
  await page.goto('/tour/#fields')
  await page.getByRole('button', { name: 'All demos' }).click()
  const section = page.locator('#slides section').filter({ hasText: 'Response variables' })
  await expect(section.getByRole('button')).toHaveText([
    'Search body',
    'Fields',
    'Conditions',
    'Saved value',
  ])
  await section.getByRole('button', { name: 'Capture a value with conditions' }).click()
  for (const key of ['environment', 'find', 'autocomplete', 'tests']) {
    await page.keyboard.press('ArrowRight')
    await expect(page).toHaveURL(new RegExp('#' + key + '$'))
  }
  await expect(page.locator('#stage img')).toHaveCount(1)
  await expect(page.locator('#stage img')).toHaveAttribute('src', /tests\.gif/)
})
