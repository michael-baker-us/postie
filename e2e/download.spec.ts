import type { Page } from '@playwright/test'
import { expect, test } from './test'
import { readFile } from 'node:fs/promises'
import http from 'node:http'

const options = (page: Page) => page.getByRole('button', { name: 'Send options' })
const sendAndDownload = (page: Page) => page.getByRole('button', { name: 'Send and Download' })

test('Send and Download keeps tests and headers, then Send returns to the regular viewer', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByText('200 OK')).toBeVisible()
  await options(page).click()
  await expect(page.locator('.send .menu button')).toHaveText(['Send and Download'])
  await page.screenshot({
    path: 'test-results/send-options.png',
    clip: { x: 995, y: 90, width: 445, height: 212 },
  })
  const event = page.waitForEvent('download')
  await sendAndDownload(page).click()
  const file = await event
  expect(file.suggestedFilename()).toBe('response.json')
  const json = JSON.parse(await readFile(await file.path(), 'utf8'))
  expect(json.data[1].id).toBe(2)
  const panel = page.locator('.response')
  await expect(panel.getByText('response.json')).toBeVisible()
  await expect(panel.locator('.cm-content')).toHaveCount(0)
  await expect(panel.getByLabel('Save response to file')).toHaveCount(0)
  await page.screenshot({
    path: 'test-results/downloaded.png',
    clip: { x: 355, y: 420, width: 1085, height: 441 },
  })
  await panel.getByText('Test Results', { exact: false }).click()
  await expect(panel.getByText('PASS', { exact: true })).toHaveCount(2)
  await panel.getByText('Headers', { exact: false }).first().click()
  await expect(panel.locator('.headerlist')).toContainText('application/json')
  await panel.getByText('Body', { exact: true }).click()
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(panel.locator('.cm-content')).toContainText('Mechanical Keyboard')
})

test('download preserves binary bytes above the normal display limit and sends only once', async ({
  page,
}) => {
  const data = Buffer.alloc(12 * 1024 * 1024 + 3)
  for (let i = 0; i < data.length; i++) data[i] = i % 256
  const requests: unknown[][] = []
  const server = http.createServer((req, res) => {
    requests.push([req.method, req.url, req.headers['x-sample']])
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': "attachment; filename=old.bin; filename*=UTF-8''..%2Fcaf%C3%A9.bin",
    })
    res.end(data)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    await page.goto('/')
    await page.getByLabel('New request', { exact: true }).click()
    await page
      .getByLabel('Request URL')
      .fill(
        'http://127.0.0.1:' +
          (server.address() as import('node:net').AddressInfo).port +
          '/export?type=raw',
      )
    await page.locator('.request').getByText('Scripts', { exact: true }).click()
    await page.locator('.scripts .cm-content').click()
    await page.keyboard.insertText('pm.request.headers.upsert({key:"X-Sample",value:"from script"});')
    await options(page).click()
    const event = page.waitForEvent('download')
    await sendAndDownload(page).click()
    const file = await event
    expect(file.suggestedFilename()).toBe('café.bin')
    expect((await readFile(await file.path())).equals(data)).toBe(true)
    expect(requests).toEqual([['GET', '/export?type=raw', 'from script']])
    await expect(page.locator('.response')).toContainText('café.bin')
    await expect(page.locator('.metrics')).toContainText('12.00 MiB')
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(page.locator('.response')).toContainText('Use Send and Download')
    expect(requests).toHaveLength(2)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})

test('cancelling a download stops the in-flight request without saving a partial file', async ({
  page,
}) => {
  const started = Promise.withResolvers<void>()
  const server = http.createServer((req, res) => {
    res.write('incomplete')
    started.resolve()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  try {
    const downloads: import('@playwright/test').Download[] = []
    page.on('download', (file) => downloads.push(file))
    await page.goto('/')
    await page
      .getByLabel('Request URL')
      .fill('http://127.0.0.1:' + (server.address() as import('node:net').AddressInfo).port + '/slow')
    await options(page).click()
    await sendAndDownload(page).click()
    await started.promise
    await expect(page.getByText('Downloading response…')).toBeVisible()
    await expect(options(page)).toBeDisabled()
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page.getByText('Request cancelled')).toBeVisible()
    await expect(options(page)).toBeEnabled()
    expect(downloads).toHaveLength(0)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
