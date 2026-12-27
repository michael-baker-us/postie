import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { EventEmitter, once } from 'node:events'
import { PassThrough } from 'node:stream'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import fs from 'node:fs'
import http from 'node:http'
import { createServer, run } from '../server/index.ts'

async function setup(t: TestContext, dev = false) {
  const directory = fs.mkdtempSync(join(tmpdir(), 'postie-http-'))
  const dist = join(directory, 'static')
  fs.mkdirSync(join(dist, 'assets'), { recursive: true })
  fs.writeFileSync(join(dist, 'assets', 'data.bin'), 'abc')
  fs.writeFileSync(join(dist, 'index.html'), 'Hello')
  fs.writeFileSync(join(dist, 'postie.svg'), '<svg/>')
  const server = await createServer({ directory, dev, dist })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    server.close()
    await once(server, 'close')
    fs.rmSync(directory, { recursive: true, force: true })
  })
  const host = '127.0.0.1:' + (process.env.PORT || 3210)
  const headers = {
    host,
    origin: 'http://' + host,
    'x-postie': 'local',
    'sec-fetch-site': 'same-origin',
  }
  return (path: string, body: string | Buffer = '', overrides = {}, method = 'POST') =>
    new Promise<{ status?: number; body: string; type?: string }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: (server.address() as import('node:net').AddressInfo).port,
          path,
          method,
          headers: { ...headers, ...overrides },
        },
        (res) => {
          const parts: Buffer[] = []
          res.on('data', (b) => parts.push(b))
          res.on('end', () =>
            resolve({
              status: res.statusCode,
              body: Buffer.concat(parts).toString(),
              type: res.headers['content-type'],
            }),
          )
        },
      )
      req.on('error', reject)
      req.end(body)
    })
}
test('local API validates the browser origin, request format, size and export revision', async (t) => {
  const call = await setup(t)
  for (const headers of [
    { host: 'unexpected.test' },
    { origin: 'https://example.test' },
    { 'x-postie': 'other' },
    { 'sec-fetch-site': 'cross-site' },
  ])
    assert.equal((await call('/api/load', '', headers)).status, 403)
  assert.equal((await call('/api/load', '', {}, 'GET')).status, 403)
  assert.equal((await call('/api/load', '{')).status, 400)
  assert.equal((await call('/api/not-found')).status, 404)
  const loaded = JSON.parse((await call('/api/load')).body)
  assert.match((await call('/api/export', '{}')).body, /changed on disk/)
  assert.match(
    (await call('/api/export', JSON.stringify({ revision: loaded.revision, id: 'missing' }))).body,
    /Save this item/,
  )
  assert.match((await call('/api/import', Buffer.alloc(50 * 1024 * 1024 + 1))).body, /exceeds 50 MB/)
})
test('static files are restricted to known assets and development middleware handles missing files', async (t) => {
  const call = await setup(t)
  assert.equal((await call('/')).body, 'Hello')
  assert.equal((await call('/postie.svg')).type, 'image/svg+xml')
  for (const file of ['/assets/absent.js', '/server/index.ts'])
    assert.equal((await call(file)).status, 404)
  const dev = await setup(t, true)
  assert.match((await dev('/tour/', '', {}, 'GET')).body, /Postie in motion/)
  assert.match((await dev('/', '', {}, 'GET')).body, /src\/main.tsx/)
  assert.equal((await dev('/no-such-asset.txt', '', {}, 'GET')).status, 404)
})
test('the tour serves only its viewer and demo files', async (t) => {
  const call = await setup(t)
  const get = (file: string) => call('/tour' + file, '', {}, 'GET')
  assert.equal((await get('')).status, 302)
  assert.match((await get('/')).body, /Postie in motion/)
  assert.equal((await get('/tour.css')).type, 'text/css')
  assert.equal((await get('/build/tour.js')).type, 'text/javascript')
  assert.equal((await get('/media/split.gif')).type, 'image/gif')
  assert.equal((await get('/media/split.png')).type, 'image/png')
  for (const file of ['/media/missing.gif', '/media/', '/%2e%2e%2fguide.md', '/guide.md'])
    assert.equal((await get(file)).status, 404)
})
test('demo request bodies support forms, structured JSON, and unlabelled text', async (t) => {
  const call = await setup(t)
  const post = async (body: string, type?: string) =>
    JSON.parse((await call('/demo/orders', body, type ? { 'content-type': type } : {})).body)
  assert.equal((await post('abc')).data, 'abc')
  assert.equal((await post('name=hello+world', 'application/x-www-form-urlencoded')).name, 'hello world')
  assert.equal((await post('{"count":7}', 'application/vnd.test+json')).count, 7)
  assert.equal(
    (
      await post(
        '--test\r\nContent-Disposition: form-data; name="value"\r\n\r\nok\r\n--test--',
        'multipart/form-data; boundary=test',
      )
    ).value,
    'ok',
  )
})
function stream(t: TestContext, download = false) {
  const child = Object.assign(new EventEmitter(), {
    send: t.mock.fn(),
    kill: t.mock.fn(),
    stdout: new PassThrough(),
  })
  const res = Object.assign(new PassThrough(), { setHeader: t.mock.fn(), writeHead: t.mock.fn() })
  const chunks: Buffer[] = []
  res.on('data', (b) => chunks.push(b))
  run(
    { download, collection: { item: [] } },
    res as unknown as http.ServerResponse,
    (() => child) as unknown as typeof import('node:child_process').fork,
  )
  return { child, res, text: () => Buffer.concat(chunks).toString() }
}
test('run deadline, late events, worker exit and process errors terminate a stream exactly once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const failure of ['timeout', 'exit', 'error']) {
    const { child, res, text } = stream(t)
    const closed = once(res, 'close')
    if (failure === 'timeout') t.mock.timers.tick(1800000)
    else child.emit(failure, Error('worker error'))
    await closed
    child.emit('message', { result: {} })
    child.emit('exit')
    assert.match(JSON.parse(text()).error, /timed out|worker error|stopped unexpectedly/)
    assert.equal(child.kill.mock.callCount(), 1)
  }
})
test('binary transfers are destroyed if the worker or its output pipe fails', async (t) => {
  for (const failure of ['error', 'pipe']) {
    const { child, res } = stream(t, true)
    const closed = new Promise((r) => res.once('close', r))
    res.on('error', () => {})
    child.emit('message', { done: {}, result: { filename: 'test', bytes: 1 } })
    if (failure === 'error') child.emit('error', Error('stopped'))
    else child.stdout.destroy(Error('broken pipe'))
    await closed
    assert.equal(res.destroyed, true)
  }
})

test('generated assets without a known MIME type use the generic binary type', async (t) => {
  const call = await setup(t)
  const response = await call(
    '/assets/data.bin',
    '',
    { host: 'localhost:' + (process.env.PORT || 3210) },
    'GET',
  )
  assert.equal(response.type, 'application/octet-stream')
  assert.equal(response.body, 'abc')
})
test('successful downloads finish on the last byte even after a worker exits', async (t) => {
  const { child, res, text } = stream(t, true)
  const closed = once(res, 'close')
  child.emit('message', { done: {}, result: { filename: 'test', bytes: 3 } })
  child.stdout.end('abc')
  child.emit('exit')
  await closed
  assert.ok(text().endsWith('abc'))
})
