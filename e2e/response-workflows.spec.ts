import type { Page, Locator } from '@playwright/test'
import { test, expect } from './test'
import { choose } from './dropdown'

const button = (p: Page | Locator, name: string) => p.getByRole('button', { name, exact: true })
const panel = (p: Page) => p.getByRole('dialog')
const stream = (result: object, done = { values: [], variables: [] }) =>
  JSON.stringify({ result }) + '\n' + JSON.stringify({ done }) + '\n'
const example = async (p: Page, body: unknown, code = 200) => {
  const values = typeof body === 'string' ? body : JSON.stringify(body)
  const result = {
    id: 'list-products',
    name: 'Example',
    method: 'GET',
    url: 'http://localhost',
    code,
    status: 'Test',
    body: values,
    tests: [],
    logs: [],
    bytes: values.length,
    ms: 1,
    headers: [
      { key: 'Set-Cookie', value: 'a=b' },
      { key: 'Set-Cookie', value: 'flag=true' },
      { key: 'x-custom', value: 'data' },
    ],
  }
  await p.route('**/api/load', async (route) => {
    const data = await (
      await route.fetch({
        headers: {
          ...route.request().headers(),
          origin: new URL(route.request().url()).origin,
          'sec-fetch-site': 'same-origin',
        },
      })
    ).json()
    await route.fulfill({ json: { ...data, example: true } })
  })
  await p.route('**/api/example', (route) => route.fulfill({ body: stream(result) }))
  await p.goto('/')
  await expect(p.locator('.response .cm-content')).toBeVisible()
}
const capture = async (p: Page) => button(p.locator('.response'), 'Capture value').click()
const option = (p: Page, pattern: string | RegExp) =>
  panel(p).locator('.fieldList').getByRole('button', { name: pattern })
test('nested array matching keeps its conditions when switching fields and supports boolean comparisons', async ({
  page: p,
}) => {
  await example(p, {
    teams: [
      {
        name: 'A',
        users: [
          { id: 1, active: true, name: 'Ada' },
          { id: 2, active: false, name: 'Ben' },
        ],
      },
    ],
    other: [{ users: [{ id: 3 }] }],
  })
  await capture(p)
  await option(p, /teams.*users\[0\].id /).click()
  const dialog = panel(p)
  const select = (label: string, value: string) => choose(dialog.getByLabel(label), value)
  await button(dialog, 'Conditions').click()
  await select('Array to search', 'teams')
  await select('Array to search', 'teams[0].users')
  await select('Condition field 1', 'active')
  await select('Condition value 1', 'false')
  await expect(dialog.locator('.capturePreview code')).toHaveText('2')
  await select('Comparison 1', 'does not equal')
  await expect(dialog.locator('.capturePreview code')).toHaveText('1')
  await button(dialog, 'Change field').click()
  await option(p, /users\[0\].name /).click()
  await expect(dialog.locator('.capturePreview code')).toHaveText('Ada')
  await button(dialog, 'Add condition').click()
  await select('Match conditions', 'any')
  await button(dialog, 'Remove condition 2').click()
  await button(dialog, 'Position [0]').click()
  await button(dialog, 'Conditions').click()
  await expect(dialog.getByLabel('Comparison 1')).toHaveText('does not equal')
  await button(dialog, 'Remove condition 1').click()
  await expect(dialog.locator('.conditionRow')).toHaveCount(0)
  await button(dialog, 'Conditions').click()
  await button(dialog, 'Change field').click()
  await option(p, /other.*users\[0\].id /).click()
  await expect(dialog.locator('.conditionRow')).toHaveCount(0)
  await expect(dialog.locator('.capturePreview code')).toHaveText('3')
})
test('large field lists paginate, reset search, and follow matches outside the filtered rows', async ({
  page: p,
}) => {
  await example(p, {
    rows: Array.from({ length: 96 }, (_, i) => ({ id: i, name: 'User ' + i, enabled: true })),
  })
  await capture(p)
  const dialog = panel(p)
  const find = dialog.getByLabel('Find response field')
  await button(dialog, 'Show more fields').click()
  await expect(dialog.locator('.fieldList button').first()).toBeVisible()
  await find.fill('absent')
  await find.press('Enter')
  await button(dialog, 'Clear filters').click()
  await find.fill('rows[0].id')
  await option(p, /rows\[0\].id /).click()
  await button(dialog, 'Conditions').click()
  const value = dialog.getByLabel('Condition value 1', { exact: true })
  await value.press('Enter')
  await value.click()
  await value.click()
  await value.press('ArrowUp')
  await value.press('Escape')
  await value.press('ArrowDown')
  await value.press('ArrowUp')
  await value.press('Enter')
  await value.fill('User 77')
  await expect(dialog.locator('.capturePreview code')).toHaveText('77')
  await button(dialog, 'Change field').click()
  await button(dialog, 'Clear search').click()
  await expect(find).toHaveValue('')
})
test('non-JSON capture handles clipboard and save failures, and can switch between once and auto-update', async ({
  page: p,
}) => {
  await p.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async () => {
          throw Error('blocked')
        },
      },
    }),
  )
  await example(p, 'plain text')
  await p.getByLabel('Generate code').click()
  await button(panel(p), 'Copy').click()
  await expect(p.getByRole('alert')).toContainText('copy it manually')
  await p.keyboard.press('Escape')
  await button(p.locator('.request'), 'Scripts').click()
  await button(p, 'Post-response').click()
  await button(p.locator('.captureRules'), 'Capture value').click()
  const dialog = panel(p)
  const name = dialog.getByLabel('Variable name')
  await expect(name).toHaveValue('response')
  await button(dialog, 'Copy {{response}}').click()
  await expect(dialog).toContainText('Could not copy')
  await p.evaluate(() => {
    navigator.clipboard.writeText = async (text) => {
      window.copied = text
    }
  })
  await button(dialog, 'Copy {{response}}').click()
  expect(await p.evaluate(() => window.copied)).toBe('{{response}}')
  await name.fill('')
  await name.press('Enter')
  await expect(dialog).toContainText('Enter a variable name')
  await name.fill('baseUrl')
  await button(dialog, 'Save once').click()
  await button(dialog, 'Auto-update').click()
  await p.route('**/api/save', (r) => r.fulfill({ status: 400, json: { error: 'Conflict' } }))
  await button(dialog, 'Save variable').click()
  await expect(dialog).toContainText('Conflict')
  await expect(button(dialog, 'Save variable')).toBeEnabled()
})
test('response tools copy, download, search, and filter cookie headers', async ({
  page: p,
  context,
}) => {
  await context.grantPermissions(['clipboard-write', 'clipboard-read'])
  await example(p, { first: 'same', second: 'same' })
  const response = p.locator('.response')
  await button(response, 'Copy response').click()
  expect(JSON.parse(await p.evaluate(() => navigator.clipboard.readText())).first).toBe('same')
  const file = p.waitForEvent('download')
  await button(response, 'Save response to file').click()
  expect((await file).suggestedFilename()).toMatch(/\.json$/)
  await button(response, 'Search response').click()
  await p.getByLabel('Find in response').fill('same')
  await button(p, 'Previous match').click()
  await button(response, 'All').click()
  await button(response, 'Close search').click()
  await expect(response.locator('button[aria-label="Copy response"] .lucide-check')).toHaveCount(0)
  await response.locator('.cm-gutters').click({ button: 'right' })
  await expect(panel(p)).toHaveCount(0)
  await response.getByRole('button', { name: /Cookies/ }).click()
  await expect(response.locator('.headerlist')).toContainText('flag=true')
  await expect(response.locator('.headerlist')).not.toContainText('x-custom')
  await response.getByLabel('Capture Set-Cookie as a variable').last().click()
  await expect(panel(p).locator('.capturePreview code')).toHaveText('flag=true')
})
test('failed response conditions wait for a success and never save a single value', async ({
  page: p,
}) => {
  await example(p, { ok: true }, 404)
  await capture(p)
  await option(p, /^ok /).click()
  await button(panel(p), 'Conditions').click()
  await expect(panel(p)).toContainText('Waiting for a successful response')
  await button(panel(p), 'Save once').click()
  await expect(button(panel(p), 'Save variable')).toBeDisabled()
})

test('large response search caps matches while navigation and field lookup still work', async ({
  page,
}) => {
  await example(page, { empty: '', message: 'x'.repeat(12010) + 'needle' })
  const response = page.locator('.response')
  await button(response, 'Search response').click()
  const search = page.getByLabel('Find in response')
  await search.fill('x')
  await expect(response.locator('.findCount')).toHaveText('1 of 10,000+')
  await expect(button(response, 'All')).toBeDisabled()
  await search.fill('needle')
  await search.press('Shift+Enter')
  await expect(response.locator('.findCount')).toHaveText('1 of 1')
  await search.fill('absent')
  await search.press('F3')
  await expect(response.locator('.findCount')).toHaveText('No matches')
  await search.press('Escape')
  await capture(page)
  const find = panel(page).getByLabel('Find response field')
  await find.fill('needle')
  await expect(panel(page).locator('.fieldList mark')).toHaveText('needle')
  await find.press('ArrowUp')
  await find.press('Enter')
  await expect(panel(page).locator('.capturePreview code')).toHaveText('x'.repeat(12010) + 'needle')
})

test('a rule can match records beyond the first five thousand suggested fields', async ({ page }) => {
  await example(
    page,
    Array.from({ length: 1800 }, (_, i) => ({ name: 'item' + i, id: i })),
  )
  await capture(page)
  const dialog = panel(page)
  await option(page, /\[0\].id /)
    .first()
    .click()
  await button(dialog, 'Conditions').click()
  await dialog.getByLabel('Condition value 1', { exact: true }).fill('item1799')
  await expect(dialog.locator('.capturePreview code')).toHaveText('1799')
  await expect(dialog.locator('.capturePreview')).toContainText('[1799].id')
})
