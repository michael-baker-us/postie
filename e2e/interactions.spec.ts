import { visibleBox } from './bounds'
import type { Locator, Page } from '@playwright/test'
import { test, expect } from './test'
import { choose } from './dropdown'

const btn = (root: Page | Locator, name: string) => root.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
const click = (root: Page | Locator, name: string) => btn(root, name).click()
const url = (p: Page) => p.getByLabel('Request URL')
const failure = { status: 400, json: { error: 'File conflict' } }
const apiLoad = async (p: Page, change: (workspace: import('../src/model').Workspace) => void) => {
  await p.route('**/api/load', async (r) => {
    const response = await r.fetch({
      postData: { workspaceId: 'default' },
      headers: {
        ...r.request().headers(),
        origin: new URL(r.request().url()).origin,
        'sec-fetch-site': 'same-origin',
      },
    })
    const data = await response.json()
    change(data)
    await r.fulfill({ json: data })
  })
}
test('an unavailable workspace can be recovered and invalid metadata is displayed', async ({
  page: p,
}) => {
  await p.addInitScript(() => sessionStorage.setItem('postie.workspace', 'unavailable'))
  await p.route('**/api/load', (r) => r.fulfill(failure), { times: 1 })
  await p.goto('/')
  await expect(p.getByRole('alert')).toContainText('File conflict')
  await click(p, 'Open default workspace')
  await p.route('**/api/workspaces', (r) => r.fulfill(failure), { times: 1 })
  await p.locator('.workspace').click()
  await expect(p.getByRole('alert')).toContainText('File conflict')
  await p.keyboard.press('Escape')
  await p.route('**/api/workspaces', (r) =>
    r.fulfill({ json: [{ error: 'Duplicate workspace ID in copy/_workspace.yaml', root: 'copy' }] }),
  )
  await p.locator('.workspace').click()
  await expect(dialog(p)).toContainText('copy/_workspace.yaml')
})
test('server errors preserve drafts, original collection order and export state', async ({
  page: p,
}) => {
  await p.route('**/api/example', (r) => r.fulfill(failure))
  await p.goto('/')
  await expect(p.locator('.toast')).toContainText('File conflict')
  await p.route('**/api/save', (r) => r.fulfill(failure))
  await p.route('**/api/export', (r) => r.fulfill(failure))
  await url(p).fill('http://localhost/draft')
  await p.locator('.toast').click()
  await p.keyboard.press('Control+s')
  await expect(p.locator('.toast')).toContainText('File conflict')
  await expect(url(p)).toHaveValue('http://localhost/draft')
  expect(
    await p.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))),
  ).toBe(true)
  await p.locator('.toast').click()
  await p.getByLabel('New collection').click()
  await dialog(p).getByLabel('Name', { exact: true }).fill('Rejected')
  await click(dialog(p), 'Save')
  await expect(p.locator('.toast')).toContainText('File conflict')
  await p.keyboard.press('Escape')
  await p.locator('.toast').click()
  await p.getByLabel('Actions for Storefront API', { exact: true }).click()
  await click(p.locator('.treeMenu'), 'Export for Newman')
  await click(dialog(p), 'Download JSON')
  await expect(p.locator('.toast')).toContainText('File conflict')
  await p.keyboard.press('Escape')
  await p.locator('.toast').click()
  const rows = p.locator('.tree')
  await rows
    .filter({ hasText: 'Get all products' })
    .dragTo(rows.filter({ hasText: 'Get product by ID' }))
  await expect(p.locator('.toast')).toContainText('File conflict')
})
test('pane keyboard expansion, scroll gestures, tab menu and console drag-to-close', async ({
  page: p,
}) => {
  await p.goto('/')
  const tabs = p.locator('.filetab')
  await tabs.nth(1).press('Enter')
  await expect(tabs.nth(1)).toHaveClass(/current/)
  await tabs.first().press('Space')
  await tabs.first().press('Shift+F10')
  await dialog(p).getByRole('button').first().press('ArrowDown')
  await p.keyboard.press('Escape')
  await p.locator('.openTabs').last().dispatchEvent('wheel', { deltaY: 120 })
  await p.locator('.reqTabs').dispatchEvent('wheel', { deltaY: 120 })
  await p.locator('.reqTabs').dispatchEvent('wheel', { deltaX: 60 })
  await p.locator('.responseHeader').dispatchEvent('dblclick')
  await p.getByLabel('Expand response', { exact: true }).press('Enter')
  await expect(p.locator('.paneStrip')).toHaveCount(0)
  await click(p, 'Show console')
  const handle = p.getByLabel('Resize console')
  await handle.dispatchEvent('pointerdown', { button: 2, isPrimary: true })
  await handle.dispatchEvent('pointerup', { pointerId: -1 })
  const b = await visibleBox(handle)
  await p.mouse.move(b.x + 10, b.y + 2)
  await p.mouse.down()
  await p.mouse.move(b.x + 10, p.viewportSize()!.height - 38)
  await expect(p.getByText('Release to close')).toBeVisible()
  await p.mouse.up()
  await expect(p.locator('.console')).toHaveCount(0)
})
test('legacy editor data, secret rows and keyboard dropdown search', async ({ page: p }) => {
  await apiLoad(p, (ws) => {
    const req = ws.collections.find((n: { id: string }) => n.id === 'store')!.item![0].item![0]
    req.pathVariables = [{ key: 'id', value: '12' }]
    req.request!.auth = { type: 'custom', custom: [] }
  })
  await p.goto('/')
  const path = p.locator('.rows').filter({ hasText: 'Path Variables' })
  await path.getByLabel('Value 1').fill('123')
  await path.getByLabel('Description 1').fill('identifier')
  await path.getByLabel('Clear all rows').click()
  await click(dialog(p), 'Cancel')
  await expect(path.getByLabel('Value 1')).toHaveValue('123')
  await path.getByLabel('Remove row').click()
  await click(p, 'Authorization')
  const auth = p.getByLabel('Auth Type', { exact: true })
  await auth.press('Enter')
  await expect(auth).toHaveAttribute('aria-expanded', 'true')
  await auth.press('Escape')
  await auth.press('End')
  await auth.press('Home')
  await auth.press('Escape')
  await auth.press('b')
  await auth.press('a')
  await auth.press('Enter')
  await expect(auth).toHaveText('Basic Auth')
  await p.locator('.auth input').first().fill('local')
  await p.locator('.auth input').last().fill('secret')
  await choose(auth, 'No Auth')
  await expect(p.locator('.auth')).toContainText('No authorization')
  await p.getByLabel('Environment quick look').click()
  await click(dialog(p), 'Edit environment')
  const vars = p.locator('.request-content')
  await vars.getByLabel('Key 1', { exact: true }).fill('testLocal')
  await choose(vars.getByLabel('Variable type').first(), 'secret')
  await expect(vars.getByLabel('Value 1', { exact: true })).toHaveAttribute('type', 'password')
  await click(vars, 'Show secrets')
  await expect(vars.getByLabel('Value 1', { exact: true })).toHaveAttribute('type', 'text')
  await click(vars, 'Hide secrets')
})
test('sidebar filter folding, additional actions, and running from the editor', async ({ page: p }) => {
  await p.goto('/')
  await p.getByPlaceholder('Filter', { exact: true }).fill('Get all products')
  const root = p.locator('.tree').first()
  await root.click({ position: { x: 12, y: 14 } })
  await root.click({ position: { x: 12, y: 14 } })
  await p.getByPlaceholder('Filter', { exact: true }).clear()
  await click(p, 'More actions')
  await click(dialog(p), 'Import')
  await p.keyboard.press('Escape')
  await click(p, 'More actions')
  await click(dialog(p), 'Collapse all')
  await expect(p.locator('.tree').filter({ hasText: 'Get all products' })).toHaveCount(0)
  await p.locator('.crumbs button').first().click()
  await click(p.locator('.crumbbar'), 'Run')
  await expect(p.getByRole('region', { name: 'Collection Runner' })).toContainText('Run configuration')
})
test('hover previews dismiss on scroll and pointer exit, and selection cancels URL suggestions', async ({
  page: p,
}) => {
  await p.goto('/')
  await url(p).fill('{{unrecognized}}/items')
  await url(p).hover({ position: { x: 25, y: 15 } })
  const popup = p.locator('.variables-popup')
  await expect(popup).toContainText('Unresolved')
  await p.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(popup).toHaveCount(0)
  await p.mouse.move(1, 1)
  await url(p).hover({ position: { x: 25, y: 15 } })
  await popup.hover()
  await p.mouse.move(1, 1)
  await expect(popup).toHaveCount(0)
  await url(p).fill('{{base')
  await expect(popup).toBeVisible()
  await p.locator('.tree').first().dispatchEvent('scroll')
  await expect(popup).toHaveCount(0)
  await url(p).selectText()
  await url(p).press('Control+Space')
  await expect(popup).toHaveCount(0)
})

test('collection-only script updates are undoable and secret flags survive subsequent runs', async ({
  page: p,
}) => {
  await apiLoad(p, (ws) => {
    ws.example = false
    ws.collections.find((c: { id: string }) => c.id === 'store')!.variable = [
      { key: 'secretKey', type: 'secret', value: 'old' },
      { key: 'ordinary', value: 'before' },
    ]
  })
  const calls: { value: string }[][] = []
  await p.route('**/api/run', (r) => {
    const { collection, environment } = r.request().postDataJSON()
    calls.push(collection.variable)
    const done = {
      variables: [
        { key: 'secretKey', value: 'next' },
        { key: 'ordinary', value: 'after' },
      ],
      values: environment.values,
    }
    return r.fulfill({ body: JSON.stringify({ done }) + '\n' })
  })
  await p.goto('/')
  const send = async () => {
    await click(p, 'Send')
    await expect(btn(p, 'Send')).toBeVisible()
  }
  await send()
  await click(p, 'Undo')
  await click(p, 'Redo')
  await send()
  expect(calls[0][0].value).toBe('old')
  expect(calls[1]).toEqual([
    { key: 'secretKey', type: 'secret', value: 'next' },
    { key: 'ordinary', value: 'after' },
  ])
})
test('a response cannot overwrite pending environment edits or a newer save made while sending', async ({
  page: p,
}) => {
  await p.route('**/api/save', (r) => r.fulfill({ json: { revision: 'local-save' } }))
  await p.goto('/')
  await expect(p.locator('.response .cm-content')).toBeVisible()
  const edit = async () => {
    await click(p, 'Environment quick look')
    await click(dialog(p), 'Edit environment')
    await p.getByLabel('Value 1', { exact: true }).fill('local-edit')
  }
  await edit()
  await click(p.locator('nav'), 'Collections')
  await click(p.locator('.response'), 'Capture value')
  await dialog(p).getByLabel('Find response field').fill('data[0].name')
  await dialog(p).getByLabel('Find response field').press('Enter')
  await click(dialog(p), 'Save variable')
  await expect(dialog(p)).toContainText('pending environment edits')
  const pending = new Promise<import('@playwright/test').Route>((resolve) =>
    p.route('**/api/run', (route) => resolve(route)),
  )
  await click(p, 'Send')
  const request = await pending
  await click(p.locator('nav'), 'Environments')
  await p.keyboard.press('Control+s')
  await expect(p.locator('.toast')).toHaveText('Saved to local files')
  await request.fulfill({
    body:
      JSON.stringify({ done: { variables: [], values: [{ key: 'baseUrl', value: 'runtime' }] } }) + '\n',
  })
  await expect(p.locator('.toast')).toContainText('Environment changed during run')
  await expect(p.getByLabel('Value 1', { exact: true })).toHaveValue('local-edit')
})
test('a history entry can reopen a discarded scratch tab', async ({ page: p }) => {
  await p.goto('/')
  await expect(url(p)).toBeVisible()
  await p.keyboard.press('Control+n')
  await expect(url(p)).toHaveValue('')
  await url(p).fill('{{postieOrigin}}/demo/orders')
  await click(p, 'Send')
  await expect(p.locator('.response')).toContainText('shipped')
  await p.locator('.filetab.current button[aria-label^="Close"]').click()
  await click(dialog(p), 'Discard')
  await click(p.locator('nav'), 'History')
  await p.locator('.history').first().click()
  await expect(url(p)).toHaveValue('{{postieOrigin}}/demo/orders')
})
test('inactive drafts retain the original revision while clean workspaces refresh from disk', async ({
  page: p,
}) => {
  let revision = 0
  await apiLoad(p, (ws) => {
    ws.example = false
    ws.revision = String(++revision)
    ws.workspaceId = revision % 2 ? 'default' : 'other'
    ws.workspaceName = revision % 2 ? 'Original' : 'Other'
    ws.collections.find((n: { id: string }) => n.id === 'store')!.item![0].item![0].request!.url =
      'http://localhost/' + revision
  })
  await p.route('**/api/workspaces', (r) =>
    r.fulfill({
      json: [
        { id: 'default', name: 'Original' },
        { id: 'other', name: 'Other' },
      ],
    }),
  )
  await p.goto('/')
  const change = async (name: string) => {
    await p.locator('header .workspace').click()
    await click(dialog(p), name)
    await expect(p.locator('header .workspace')).toHaveText(name)
  }
  await url(p).fill('http://localhost/draft')
  await change('Other')
  await expect(url(p)).toHaveValue('http://localhost/2')
  await change('Original')
  await expect(url(p)).toHaveValue('http://localhost/draft')
  await p.route('**/api/save', (r) => r.fulfill(failure))
  const outgoing = p.waitForRequest('**/api/save')
  await p.keyboard.press('Control+s')
  expect((await outgoing).postDataJSON().revision).toBe('1')
  await change('Other')
  await expect(url(p)).toHaveValue('http://localhost/4')
})
test('long editor gutters reset on tab change', async ({ page: p }) => {
  await apiLoad(p, (ws) => {
    ws.example = false
    const req = ws.collections.find((c: { id: string }) => c.id === 'store')!.item![0].item![0].request
    req!.body = { mode: 'raw', raw: 'text\n'.repeat(1001) }
  })
  await p.goto('/')
  await click(p.locator('.reqTabs'), 'Body')
  const editor = p.locator('.bodyeditor .cm-content')
  await editor.focus()
  await editor.press('Control+Space')
  await p.keyboard.press('Escape')
  const gutter = () =>
    p.locator('.panes').evaluate((el) => el.style.getPropertyValue('--request-digits'))
  expect(await gutter()).toBe('4ch')
  await click(p.locator('.reqTabs'), 'Params')
  expect(await gutter()).toBe('')
})
test('a tooltip closes when its source loses the label', async ({ page: p }) => {
  await p.goto('/')
  const theme = p.getByLabel('Toggle theme')
  await theme.hover()
  await expect(p.getByRole('tooltip')).toContainText('Toggle theme')
  await theme.evaluate((el) => el.removeAttribute('data-tip'))
  await expect(p.getByRole('tooltip')).toHaveCount(0)
})
