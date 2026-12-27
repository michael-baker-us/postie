import type { Page, Locator } from '@playwright/test'
import { test, expect } from './workspace'
import { choose } from './dropdown'

const button = (page: Page | Locator, name: string) => page.getByRole('button', { name, exact: true })
const panel = (page: Page) => page.getByRole('region', { name: 'API specifications' })

test('Petstore shows authorization, expandable models, operation links and XML drafts', async ({
  page,
  context,
}) => {
  const viewer = panel(page)
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/run') || !r.url().startsWith(new URL(page.url()).origin))
      outgoing.push(r.url())
  })
  await button(page, 'Specs').click()
  await page
    .locator('aside')
    .getByRole('button', { name: /Swagger Petstore/ })
    .click()
  await expect(viewer.getByText('Everything about your Pets')).toBeVisible()
  await button(viewer, 'Authorization').click()
  await expect(viewer.locator('.specSecurity')).toContainText(['modify pets in your account'])
  await button(viewer, 'Authorization').click()
  const row = viewer.locator('.specRow').filter({ hasText: 'Update an existing pet.' })
  await button(row, 'Authorization for PUT /pet').click()
  await expect(row.locator('.specSecurity')).toContainText('Required scopes')
  await button(row, 'Authorization for PUT /pet').click()
  await row.locator('.specOperation').click()
  await expect(row.locator('.specStatus')).toHaveText(['200', '400', '404', '422', 'default'])
  const body = row.locator('.specExample').first()
  await button(body, 'Schema').click()
  await body.locator('summary').filter({ hasText: 'category' }).click()
  await expect(body.locator('.specFields .specFields')).toContainText('Dogs')
  await expect(body.locator('.specFields').first()).toContainText('pending')
  await choose(row.getByLabel('Request content type'), 'application/xml')
  await expect(body.locator('pre')).toContainText('<name>doggie</name>')
  await expect(body.locator('pre')).toContainText('<photoUrl>string</photoUrl>')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await button(row, 'Copy operation link').click()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(url).toContain('#spec?')
  await page.goto(url)
  await expect(row.locator('.specOperation')).toHaveAttribute('aria-expanded', 'true')
  await expect(viewer.getByPlaceholder('Filter by path, tag or operation')).toHaveValue('PUT /pet')
  await choose(row.getByLabel('Request content type'), 'application/xml')
  await button(row, 'Open request').click()
  await page.locator('[data-tour-tab="Body"]').click()
  await expect(page.locator('.bodyeditor')).toContainText('<name>doggie</name>')
  expect(outgoing).toEqual([])
})

test('Markdown, multi-tag endpoints, server variables and event docs stay local', async ({ page }) => {
  const viewer = panel(page)
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('.example.org') || r.url().includes('/api/run')) outgoing.push(r.url())
  })
  await button(page, 'Specs').click()
  await button(page, 'Import spec').click()
  const dialog = page.getByRole('dialog')
  const callback = {
    post: {
      requestBody: { content: { 'application/json': { example: { ready: true } } } },
      responses: { 204: { description: 'Received' } },
    },
  }
  const doc = {
    openapi: '3.1.0',
    info: {
      title: 'Events API',
      version: '1',
      description:
        '**Events** [Guide](https://docs.example.org/) ![Image](https://docs.example.org/pixel) [Bad](javascript:alert(1))',
    },
    tags: [{ name: 'Events' }, { name: 'Accounts' }],
    servers: [
      {
        url: 'https://{stage}.example.org',
        variables: { stage: { default: 'dev', enum: ['dev', 'qa'] } },
      },
    ],
    paths: {
      '/subscribe': {
        post: {
          tags: ['Accounts', 'Events'],
          operationId: 'subscribe',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 10 } },
          ],
          responses: {
            200: {
              description: 'Accepted',
              headers: { 'X-Count': { schema: { type: 'integer' } } },
              links: { Next: { operationId: 'subscribe' } },
            },
          },
          callbacks: { ready: { '{$request.body#/callback}': callback } },
        },
      },
    },
    webhooks: { notification: callback },
  }
  await dialog.locator('textarea').fill(JSON.stringify(doc))
  await button(dialog, 'Import spec').click()
  const intro = viewer.locator('.specIntro')
  await expect(intro.locator('.specMarkdown strong')).toHaveText('Events')
  await expect(intro.locator('a')).toHaveCount(1)
  await expect(intro.locator('img')).toHaveCount(0)
  await button(intro, 'Variables').click()
  await choose(intro.getByLabel('Server variable stage'), 'qa')
  await expect(viewer.locator('.specGroupTitle button')).toHaveText([/Events/, /Accounts/])
  await expect(viewer.locator('.specGroup .specSummary')).toHaveCount(2)
  await viewer.locator('.specGroup .specOperation').first().click()
  await expect(viewer.locator('.specParam').last()).toContainText('maximum 10')
  await expect(viewer.locator('.specHeaders')).toContainText('X-Count')
  await viewer.locator('.specLinksColumn summary').click()
  await expect(viewer.locator('.specLinksColumn')).toContainText('subscribe')
  for (const event of ['Callback · ready', 'Webhooks']) {
    const section = viewer.locator('.specEvents').filter({ hasText: event })
    await section.locator('.specOperation').click()
    await expect(section).toContainText('Received')
    await expect(button(section, 'Open request')).toHaveCount(0)
  }
  await button(viewer, 'Open request').click()
  await expect(page.getByLabel('Request URL')).toHaveValue('https://qa.example.org/subscribe')
  await button(page.locator('nav'), 'Specs').click()
  await button(viewer, 'Remove spec').click()
  await button(viewer, 'Remove file').click()
  await expect(viewer.getByRole('heading', { name: /Swagger Petstore/ })).toBeVisible()
  expect(outgoing).toEqual([])
})
