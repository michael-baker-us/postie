import type { Events } from 'postman-runtime'
import type { WorkerMessage } from '../shared/contracts.ts'
import type { Result } from '../src/model.ts'
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import runtime from 'postman-runtime'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { execute } from '../server/run.ts'
import { demo } from '../server/demo.ts'
import { serve } from './fixtures.ts'

test('demo resources handle pagination, edits, deletes and invalid IDs without storing changes', () => {
  const call = (url: string, method = 'GET', body?: object) =>
    demo(new URL('/demo/' + url, 'http://localhost'), method, body!) as [
      number,
      { status?: string; data: { id: number }[] },
    ]
  assert.equal(call('constructor')[0], 404)
  assert.equal(call('orders/123')[0], 404)
  assert.deepEqual(call('orders/1', 'DELETE'), [200, { deleted: true, id: 1 }])
  assert.deepEqual(call('orders', 'POST', { count: 4 }), [201, { id: 3, count: 4 }])
  assert.equal(call('orders/1', 'PUT', { status: 'sent' })[1].status, 'sent')
  assert.equal(call('orders/1')[1].status, 'shipped')
  assert.equal(call('orders?page=2&limit=1')[1].data[0].id, 2)
  assert.equal(call('orders')[1].data.length, 2)
})

test('worker sends request metadata separately from binary data and reports errors over IPC', async (t) => {
  const bytes = Buffer.from([0, 255, 2, 1])
  const { url: origin } = await serve(t, (req, res) => {
    res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''my%20file.bin")
    res.end(bytes)
  })
  const collection = {
    name: 'worker',
    item: [{ id: 'one', name: 'one', request: { method: 'GET', url: origin } }],
  }
  async function send(options: object) {
    const child = fork(new URL('../server/worker.ts', import.meta.url), [], {
      silent: true,
      execArgv: ['--experimental-strip-types'],
    })
    const messages: WorkerMessage[] = [],
      out: Buffer[] = []
    child.on('message', (msg) => messages.push(msg as WorkerMessage))
    child.stdout!.on('data', (b) => out.push(b))
    child.send({ origin, ...options })
    const [code] = await once(child, 'close')
    assert.equal(code, 0)
    return { messages, bytes: Buffer.concat(out) }
  }
  const plain = await send({ collection, runOrder: ['one'] })
  assert.equal(plain.messages[0].result!.code, 200)
  assert.ok(plain.messages[1].done)
  const bin = await send({ collection, download: true })
  assert.equal(bin.messages[0].result!.filename, 'my file.bin')
  assert.deepEqual(bin.bytes, bytes)
  assert.match((await send({})).messages[0].error!, /undefined/)
})

// Drive SDK callbacks directly for events that depend on timing or SDK failures.
function stubRuntime(t: TestContext, start: (events: Events) => void, failure?: Error) {
  const abort = t.mock.fn()
  t.mock.method(
    runtime.Runner.prototype,
    'run',
    (...[_suite, _opts, ready]: Parameters<runtime.Runner['run']>) =>
      ready(failure!, {
        start,
        abort,
        state: { collectionVariables: { values: { toJSON: () => [] } } },
      }),
  )
  return abort
}
const input = { collection: { name: 'test', item: [] }, origin: 'http://localhost' }
const row = { id: 'one', name: 'one', request: { method: 'POST' } }
const cursor = { iteration: 0 }
const details = { request: ['one'], response: ['two'] }
test('runner propagates startup, cancellation and completion errors', async (t) => {
  const signal = new AbortController()
  stubRuntime(t, () => {}, Error('startup failed'))
  await assert.rejects(
    execute(input, () => {}),
    /startup failed/,
  )
  t.mock.restoreAll()
  const abort = stubRuntime(t, (events) => {
    signal.abort()
    events.done(Error('stopped'))
  })
  await assert.rejects(
    execute(input, () => {}, signal.signal),
    /stopped/,
  )
  assert.equal(abort.mock.callCount(), 1)
  await assert.rejects(
    execute(input, () => {}, signal.signal),
    /Cancelled/,
  )
})
test('runner filters captured bodies by ID, handles skipped requests and reports SDK exceptions', async (t) => {
  const results: Result[] = []
  const bodies: Array<Omit<import('postman-runtime').Body, 'isEmpty'> & { toString?(): string }> = [
    {
      mode: 'formdata',
      formdata: {
        all: () => [{ key: 'file', type: 'file' }, { key: 'k', value: 'v' }, { disabled: true }],
      },
    },
    { mode: 'graphql', graphql: { query: 'q' } },
    { mode: 'file' },
    { mode: 'raw', toString: () => 'a'.repeat(307200) },
    { disabled: true },
  ]
  stubRuntime(t, (events) => {
    for (const body of bodies) {
      events.beforeItem(null, cursor, row)
      events.console(cursor, 'log', 'data', { flag: false })
      events.exception(cursor, 'unhandled')
      events.prerequest(null, cursor, undefined)
      events.request(null, cursor, null, null, { id: 'subrequest' })
      events.request(
        null,
        cursor,
        null,
        {
          url: 'url',
          method: 'POST',
          headers: { toJSON: () => [] },
          body: { isEmpty: () => false, ...body },
        },
        row,
      )
      events.item(null, cursor, row, null, { isSkipped: true })
    }
    events.beforeItem(null, cursor, row)
    events.request(Error('Maximum response size reached'), cursor, null, null, row)
    events.item(null, cursor, row)
    events.done()
  })
  await execute({ ...input, runDetails: details }, (r) => results.push(r))
  assert.deepEqual(JSON.parse(results[0].requestDetails!.body!), [
    { key: 'file', value: '[file]' },
    { key: 'k', value: 'v' },
  ])
  assert.equal(results[1].requestDetails!.body, '{"query":"q"}')
  assert.equal(results[2].requestDetails!.body, '[file]')
  assert.equal(results[3].requestDetails!.body, null)
  assert.equal(results[4].requestDetails!.body, '')
  assert.equal(results[4].logs[0], 'log data {"flag":false}')
  assert.equal(results[4].error, 'unhandled')
  assert.equal(results[4].skipped, true)
  assert.match(results[5].error!, /10 MiB.*Send and Download/)
})
test('download filenames prefer UTF-8 and handle invalid escapes, path components and missing names', async (t) => {
  const results: Result[] = []
  stubRuntime(t, (events) => {
    for (const [filename, header] of [
      ['dir/file?.txt', "attachment; filename*=UTF-8''%zz"],
      ['..', ''],
      [undefined, null],
    ]) {
      events.beforeItem(null, cursor, row)
      const res = {
        code: 200,
        headers: { get: () => header, toJSON: () => [] },
        contentInfo: () => ({ fileName: filename }),
      }
      events.request(null, cursor, res, null, row)
      events.item(null, cursor, row)
    }
    events.beforeItem(null, cursor, row)
    events.request(Error('Maximum response size reached'), cursor, null, null, row)
    events.item(null, cursor, row)
    events.done()
  })
  await execute({ ...input, download: true }, (r) => results.push(r))
  assert.deepEqual(
    results.map((x) => x.filename),
    ['file_.txt', 'response.bin', 'response.bin', undefined],
  )
  assert.equal(results[3].error, 'Response exceeds 512 MiB.')
})
