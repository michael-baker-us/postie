import { test, expect } from '@playwright/test'

test('payload numbers align with the text and across side-by-side editors', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  await page.locator('.request').getByRole('button', { name: 'Body', exact: true }).click()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  // Measure the text itself. CodeMirror gives the gutter and line identical
  // boxes even when their fonts put the numbers on different baselines.
  const check = async (sideBySide = true) => {
    await expect
      .poll(() =>
        page.locator('.panes .cm-editor').evaluateAll((editors, compare) => {
          const top = (el) => {
            const range = document.createRange()
            range.selectNodeContents(el)
            return range.getClientRects()[0].top
          }
          const positions = editors.map((editor) => {
            const numbers = [...editor.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].filter(
              (el) => getComputedStyle(el).visibility !== 'hidden',
            )
            const lines = [...editor.querySelectorAll('.cm-line')]
            return lines.map((line, i) => [top(line), top(numbers[i])])
          })
          if (positions.length !== 2 || positions.some((rows) => !rows.length)) return false
          return (
            positions.every((rows) => rows.every(([line, number]) => line === number)) &&
            (!compare ||
              positions[0].every(([line], i) => !positions[1][i] || line === positions[1][i][0]))
          )
        }, sideBySide),
      )
      .toBe(true)
  }
  await check(false)
  await page.getByRole('button', { name: 'Switch to side-by-side view' }).click()
  const divider = page.getByRole('separator', { name: 'Resize request and response' })
  const host = await page.locator('.panes').boundingBox()
  const handle = await divider.boundingBox()
  const y = handle.y + 100
  await page.mouse.move(handle.x + handle.width / 2, y)
  await page.mouse.down()
  for (const width of [750, 560, 310, 475]) {
    await page.mouse.move(host.x + width, y)
    await check()
  }
  await page.mouse.up()
  await page.locator('.panes').screenshot({ path: 'test-results/payload-alignment.png' })
  const response = page.locator('.response')
  await response.getByTitle('Search response').click()
  await expect(response.getByRole('search')).toBeVisible()
  await check()
  await response.getByTitle('Close search (Esc)').click()
  await response.getByRole('button', { name: 'Raw', exact: true }).click()
  await check()
  await page.getByTitle('Collapse response').click()
  await expect(page.locator('.bodyeditor .code')).toHaveCSS('padding-top', '0px')
  await page.getByTitle('Expand response').click()
  await check()
  await page.getByRole('button', { name: 'Switch to stacked view' }).click()
  await check(false)
})
