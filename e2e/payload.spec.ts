import { visibleBox } from './bounds'
import { test, expect } from './test'

test('search starts on the Body tab and can edit all selected matches', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  const request = page.locator('.request')
  await request.getByRole('button', { name: 'Body', exact: true }).click()
  await page.keyboard.press('ControlOrMeta+f')
  const find = request.getByLabel('Find in request')
  await expect(find).toBeFocused()
  await find.fill('name')
  await find.press('Escape')
  const editor = request.locator('.cm-content')
  await editor.press('ControlOrMeta+f')
  await expect(find).toHaveValue('name')
  await find.fill('a')
  await expect(request.getByRole('search')).toContainText('1 of 2')
  await request.getByRole('button', { name: 'All', exact: true }).click()
  await expect(editor).toBeFocused()
  await page.keyboard.type('A')
  await expect(editor).toContainText('"nAme": "TrAvel Pouch"')
})

test('raw request search highlights matches, navigates and replaces in the editor', async ({ page }) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  const request = page.locator('.request')
  await request.getByRole('button', { name: 'Body', exact: true }).click()
  const editor = request.locator('.cm-content')
  await editor.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText('["Pouch", "pouch", "pouches", "pouch"]')
  await editor.press('Control+f')
  const panel = request.getByRole('search', { name: 'Search request body' })
  const find = panel.getByLabel('Find in request')
  await expect(find).toBeFocused()
  await find.fill('pouch')
  await expect(panel).toContainText('1 of 4')
  await expect(editor.locator('.cm-searchMatch-selected')).toHaveText('Pouch')
  await find.press('Shift+Enter')
  await expect(panel).toContainText('4 of 4')
  await find.press('Enter')
  await expect(panel).toContainText('1 of 4')
  await panel.getByLabel('Whole words').click()
  await expect(panel).toContainText('1 of 3')
  await panel.getByLabel('Match case').click()
  await expect(panel).toContainText('1 of 2')
  await panel.getByLabel('Regular expression').click()
  await find.fill('[')
  await expect(panel).toContainText('Invalid pattern')
  await find.fill('pou.h')
  await expect(panel).toContainText('1 of 2')
  await panel.getByLabel('Next match').click()
  await expect(panel).toContainText('2 of 2')
  await panel.getByLabel('Toggle replace').click()
  const replacement = panel.getByLabel('Replace with')
  await expect(replacement).toBeFocused()
  await replacement.fill('bag')
  await page.setViewportSize({ width: 800, height: 730 })
  await expect(editor.locator('.cm-searchMatch-selected')).toBeInViewport()
  await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await replacement.press('Enter')
  await expect(editor).toHaveText('["Pouch", "pouch", "pouches", "bag"]')
  await panel.getByRole('button', { name: 'Replace all' }).click()
  await expect(editor).toHaveText('["Pouch", "bag", "pouches", "bag"]')
  await expect(panel).toContainText('No matches')
  await replacement.press('ControlOrMeta+f')
  await expect(find).toBeFocused()
  await find.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(editor).toBeFocused()
  await editor.press('ControlOrMeta+z')
  await expect(editor).toContainText('"pouch"')
})

test('payload numbers and text align in both stacked and side-by-side editors', async ({ page }) => {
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
          const top = (el: Element) => {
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
  const checkSelectors = async (stacked: boolean) => {
    const [request, response] = await page.locator('.payloadToolbar').evaluateAll((bars) =>
      bars.map((bar) => {
        const { x, y, width, height } = bar.querySelector('.segmented')!.getBoundingClientRect()
        const first = bar.querySelector('.segmented > *')!.getBoundingClientRect()
        const format = bar.querySelector('.select')?.getBoundingClientRect()
        const line = bar.parentElement!.querySelector('.cm-line')!.getBoundingClientRect()
        return {
          x,
          y,
          width,
          height,
          first: first.y,
          button: first.height,
          format: format?.x,
          line: line.y,
        }
      }),
    )
    expect(request.button).toBe(response.button)
    if (stacked) {
      expect(request.x).toBe(response.x)
      expect(request.width).toBe(response.width)
      expect(request.height).toBe(response.height)
      if (response.format != null) expect(request.format).toBe(response.format)
    } else {
      expect(request.y).toBe(response.y)
      expect(request.first).toBe(response.first)
      expect(request.line).toBe(response.line)
    }
  }
  const checkStacked = async () => {
    await checkSelectors(true)
    await check(false)
    // Compare the right edge of the digits and the start of the payload text.
    const positions = await page.locator('.panes .cm-editor').evaluateAll((editors) => {
      const bounds = (node: Element) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getClientRects()[0]
      }
      return editors.map((editor) => {
        const number = [...editor.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].find(
          (el) => getComputedStyle(el).visibility !== 'hidden',
        )
        return { number: bounds(number!).right, text: bounds(editor.querySelector('.cm-line')!).left }
      })
    })
    expect(positions[0]).toEqual(positions[1])
  }
  await page.locator('.panes').screenshot({ path: 'test-results/payload-stacked.png' })
  for (const width of [1440, 1120, 990, 900, 800, 760]) {
    await page.setViewportSize({ width, height: 900 })
    await checkStacked()
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
  const divider = page.getByRole('separator', { name: 'Resize request and response' })
  const host = await visibleBox(page.locator('.panes'))
  const handle = await visibleBox(divider)
  const y = handle.y + 100
  await page.mouse.move(handle.x + handle.width / 2, y)
  await page.mouse.down()
  for (const width of [750, 560, 310, 935, 475]) {
    await page.mouse.move(host.x + width, y)
    // At the narrowest response width, wrapping changes subsequent line positions.
    await check(width !== 935)
    await checkSelectors(false)
    const selectors = page.locator('.payloadToolbar .segmented')
    expect(
      await selectors.evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth)),
    ).toBe(true)
  }
  await page.mouse.up()
  await page.locator('.panes').screenshot({ path: 'test-results/payload-alignment.png' })
  const response = page.locator('.response')
  await response.getByLabel('Search response').click()
  await expect(response.getByRole('search')).toBeVisible()
  await expect(response.getByLabel('Toggle replace')).toHaveCount(0)
  await check()
  const request = page.locator('.request')
  await request.getByLabel('Search request').click()
  await expect(request.getByLabel('Find in request')).toBeFocused()
  await request.getByLabel('Toggle replace').click()
  await expect(request.getByLabel('Replace with')).toBeVisible()
  await check()
  await response.getByLabel('Close search').click()
  await check()
  await request.getByLabel('Close search').click()
  await response.getByRole('button', { name: 'Raw', exact: true }).click()
  await check()
  await page.getByLabel('Collapse response').click()
  await expect(page.locator('.bodyeditor .code')).toHaveCSS('padding-top', '0px')
  await page.getByLabel('Expand response').click()
  await check()
  await page.locator('footer').getByRole('button', { name: 'Switch to stacked view' }).click()
  await checkStacked()
  // Only one editor needs a four-digit line number gutter.
  await page.locator('.bodyeditor .cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(JSON.stringify(Array(1000).fill(1), null, 2))
  await expect(page.locator('.bodyeditor .cm-lineNumbers')).toContainText('1002')
  await checkStacked()
})

test('body modes match the response selector, support arrow keys and fit narrow panes', async ({
  page,
}) => {
  await page.goto('/')
  await page.locator('.filetab').getByText('Create product').click()
  const request = page.locator('.request')
  await request.getByRole('button', { name: 'Body', exact: true }).click()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.locator('.response .cm-content')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const modes = request.getByRole('radiogroup', { name: 'Body type' })
  const raw = modes.getByRole('radio', { name: 'raw' })
  await expect(raw).toBeChecked()
  const appearance = (el: import('@playwright/test').Locator) =>
    el.evaluate((node) => {
      const style = getComputedStyle(node)
      return [style.backgroundColor, style.borderRadius, style.boxShadow, style.fontWeight]
    })
  const response = page.locator('.response .segmented .chosen')
  await page.mouse.move(10, 10)
  expect(await appearance(modes.locator('.chosen'))).toEqual(await appearance(response))
  await request.locator('.modes').screenshot({ path: 'test-results/body-modes.png' })
  await raw.press('ArrowLeft')
  await expect(modes.getByRole('radio', { name: 'x-www-form-urlencoded' })).toBeChecked()
  await expect(request.locator('.bodyeditor')).not.toContainText('Content-Type')
  await page.keyboard.press('ArrowRight')
  await expect(raw).toBeChecked()
  await expect(request.locator('.bodyeditor .cm-content')).toContainText('Travel Pouch')
  await page.getByLabel('Toggle theme').click()
  await page.locator('footer').getByRole('button', { name: 'Switch to side-by-side view' }).click()
  await page.mouse.move(10, 10)
  expect(await appearance(modes.locator('.chosen'))).toEqual(await appearance(response))
  for (const width of [1440, 1090, 900]) {
    await page.setViewportSize({ width, height: 780 })
    await expect(modes).toBeVisible()
    expect(await modes.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
    await request.locator('.modes').screenshot({ path: 'test-results/body-modes-' + width + '.png' })
  }
})
