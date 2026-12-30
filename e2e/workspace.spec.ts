import { newConfiguration } from './runner'
import { choose } from './dropdown'
import { test, expect } from './test'
import { json } from 'node:stream/consumers'
test('open workspace, run tests and inspect results', async ({ page }) => {
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.screenshot({ path: 'test-results/workspace.png' })
  await page.setViewportSize({ width: 1100, height: 720 })
  await page.screenshot({ path: 'test-results/small.png' })
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.getByText('Test Results').click()
  await expect(page.getByText('PASS', { exact: true })).toHaveCount(2)
  await newConfiguration(page)
  await choose(page.getByRole('combobox', { name: 'Collection', exact: true }), 'Storefront API')
  await page.getByText('Run Storefront API').click()
  await expect(page.getByText('Run complete')).toBeVisible()
  await expect(page.getByText('10 requests')).toBeVisible()
})
test('save query changes, reload, and run scripts from the editor', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Value 2', { exact: true }).fill('2')
  await expect(page.getByLabel('Request URL')).toHaveValue('{{baseUrl}}/products?page=1&limit=2')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to local files')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Value 2', { exact: true })).toHaveValue('2')
  await page.getByRole('button', { name: 'Scripts' }).click()
  const editor = page.locator('.scripts .cm-content')
  await editor.click()
  await page.keyboard.insertText('pm.environment.set("testKey","saved");')
  await page.getByRole('button', { name: 'Post-response' }).click()
  await expect(editor).toContainText('Status code is 200')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('200 OK')).toBeVisible()
  await page.getByLabel('Environment quick look').click()
  await expect(page.getByText('testKey')).toBeVisible()
})
test('import environment and collection, then send a request with inherited scripts', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByText('Import', { exact: true }).click()
  const file = (name: string, value: unknown) => ({
    name,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(value)),
  })
  await page.locator('input[type=file]').setInputFiles([
    file('qa.postie_environment.json', {
      name: 'Local QA',
      values: [{ key: 'api', value: '{{postieOrigin}}/demo' }],
    }),
    file('suite.postie_collection.json', {
      info: { name: 'My Collection' },
      event: [
        {
          listen: 'test',
          script: {
            exec: ['pm.test("Check total", () => pm.expect(pm.response.json().total).to.eql(2));'],
          },
        },
      ],
      item: [{ name: 'Get purchases', request: { method: 'GET', url: { raw: '{{api}}/orders' } } }],
    }),
  ])
  await expect(page.getByLabel('Request URL')).toHaveValue('{{api}}/orders')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.getByText('Test Results').click()
  await expect(page.getByText('Check total')).toBeVisible()
  await expect(page.getByText('PASS', { exact: true })).toHaveCount(1)
})
test('create a collection, folder and POST request, move it and reload', async ({ page }) => {
  await page.goto('/')
  const create = async (name: string) => {
    await page.getByLabel('Name', { exact: true }).fill(name)
    await page.getByRole('dialog').getByText('Save', { exact: true }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.getByLabel('New collection').click()
  await create('Local tests')
  await page.getByLabel('Actions for Local tests').click()
  await page.getByText('Add folder', { exact: true }).click()
  await create('Shopping')
  await page.getByLabel('Actions for Shopping').click()
  await page.locator('.menu').getByText('Add request', { exact: true }).click()
  await create('Send order')
  await choose(page.getByLabel('HTTP method'), 'POST')
  await page.getByLabel('Request URL').fill('{{postieOrigin}}/demo/orders')
  await page.getByText('Body', { exact: true }).first().click()
  await page.getByText('raw', { exact: true }).first().click()
  await page.locator('.bodyeditor .cm-content').click()
  await page.keyboard.insertText('{"note":"Hello!"}')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved to local files')).toBeVisible()
  await page.getByLabel('Actions for Send order').click()
  await page.getByText('Move to…').click()
  await choose(page.getByRole('dialog').getByRole('combobox'), 'Local tests')
  await page.getByRole('dialog').getByText('Save', { exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.crumbs')).not.toContainText('Shopping')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('201 Created')).toBeVisible()
  await expect(page.locator('.response .cm-content')).toContainText('Hello!')
})

test('download a Newman collection and a separate environment with a plaintext warning', async ({
  page,
}) => {
  await page.goto('/')
  async function download(name: string, expected: string) {
    await page.locator('.tree').filter({ hasText: name }).first().click({ button: 'right' })
    await page.getByText('Export for Newman').click()
    await expect(page.getByRole('dialog')).toContainText(expected)
    const pending = page.waitForEvent('download')
    await page.getByText('Download JSON').click()
    const file = await pending
    return {
      filename: file.suggestedFilename(),
      data: (await json(await file.createReadStream())) as {
        info: { name: string }
        item: { name: string }[]
        values: unknown[]
      },
    }
  }
  const collection = await download('Storefront API', 'Newman-compatible v2.1')
  expect(collection.filename).toBe('storefront-api.postie_collection.json')
  expect(collection.data.info.name).toBe('Storefront API')
  expect(collection.data.item[0].name).toBe('Products')
  await page.getByRole('button', { name: 'Environments', exact: true }).click()
  const env = await download('Development', 'secrets in plaintext')
  expect(env.filename).toBe('development.postie_environment.json')
  expect(env.data.values).toContainEqual({
    key: 'postieOrigin',
    value: 'http://127.0.0.1:3275',
    enabled: true,
  })
})

test('New only offers creation while workspace actions stay in their own menus', async ({ page }) => {
  await page.goto('/')
  const header = page.locator('header')
  await header.getByRole('button', { name: 'New', exact: true }).click()
  const create = page.getByRole('dialog', { name: 'Create new' })
  await expect(create.locator('.choices button')).toHaveText([
    'HTTP request',
    'Collection',
    'Folder',
    'Environment',
    'Runner',
  ])
  await create.getByText('HTTP request').click()
  await expect(page.getByLabel('Request URL')).toHaveValue('')
  await header.getByRole('button', { name: 'Import' }).click()
  await expect(page.getByRole('dialog', { name: 'Import' })).toBeVisible()
  await page.keyboard.press('Escape')

  const actions = page.getByRole('dialog', { name: 'Workspace actions' })
  await page.getByLabel('More actions').click()
  await expect(actions.getByText('Collapse all')).toBeVisible()
  await expect(actions.getByText('Import')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('nav').getByText('Environments').click()
  await page.getByLabel('More actions').click()
  await expect(actions.getByText('Import')).toBeVisible()
  await expect(actions.getByText('Collapse all')).toHaveCount(0)
})

test('New → Runner opens a fresh configuration each time without starting a run', async ({ page }) => {
  await page.goto('/')
  const menu = page.getByRole('dialog', { name: 'Create new' })
  const runs: string[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/api/run')) runs.push(request.url())
  })
  async function newRunner() {
    await page.locator('header').getByRole('button', { name: 'New', exact: true }).click()
    await menu.getByRole('button', { name: 'Runner', exact: true }).click()
    await expect(menu).toBeHidden()
    await expect(page.getByRole('combobox', { name: 'Collection', exact: true })).toHaveText(
      'Select a collection',
    )
  }
  await newRunner()
  await choose(page.getByLabel('Collection', { exact: true }), 'Storefront API')
  await newRunner()
  const tabs = page.locator('.filetab[data-tool="Runner"]')
  await expect(tabs.locator('span')).toHaveText(['New configuration', 'New configuration 2'])
  await tabs.first().click()
  await expect(page.getByRole('combobox', { name: 'Collection', exact: true })).toHaveText(
    'Storefront API',
  )
  expect(runs).toEqual([])
})
