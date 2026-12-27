import type { Result } from '../src/model.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importFile } from '../server/collectionFormat.ts'
import { execute } from '../server/run.ts'
import { serve } from './fixtures.ts'

test('runs imported collection and folder scripts with data, auth, logs and assertion failures', async (t) => {
  const { url: origin } = await serve(t, (req, res) => {
    res.setHeader('Content-Type', 'application/json')
    res.end(
      JSON.stringify({
        url: req.url,
        auth: req.headers.authorization,
        iteration: req.headers['x-iteration'],
      }),
    )
  })
  const event = (listen: string, ...exec: string[]) => ({
    listen,
    script: { type: 'text/javascript', exec },
  })
  const collection = importFile({
    info: { name: 'Suite' },
    auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}' }] },
    event: [event('prerequest', 'pm.environment.set("token", "abc")')],
    item: [
      {
        name: 'Folder',
        event: [
          event(
            'prerequest',
            'pm.request.headers.upsert({key:"X-Iteration", value:String(pm.info.iteration)})',
          ),
        ],
        item: [
          {
            name: 'Lookup',
            request: {
              method: 'GET',
              url: { raw: '{{host}}/items/:id?q={{filter}}', variable: [{ key: 'id', value: '12' }] },
            },
            event: [
              event(
                'test',
                'pm.test("response",()=>pm.response.to.have.status(200))',
                'pm.test("negative",()=>pm.expect(1).to.equal(2))',
                'console.log("done")',
                'pm.collectionVariables.set("status","complete")',
              ),
            ],
          },
        ],
      },
    ],
  })
  const environment = importFile({
    name: 'Local',
    values: [{ key: 'host', value: origin }],
  })
  const results: Result[] = []
  const done = await execute(
    { collection, environment, iterations: 2, data: [{ filter: 'a' }, { filter: 'b' }] },
    (r) => results.push(r),
  )
  assert.equal(results.length, 2)
  assert.deepEqual(JSON.parse(results[1].body), {
    url: '/items/12?q=b',
    auth: 'Bearer abc',
    iteration: '1',
  })
  assert.ok(results[0].tests[0].passed)
  assert.equal(results[1].tests[1].passed, false)
  assert.match(results[0].logs[0], /done/)
  assert.equal(done.values.find((v) => v.key === 'token')!.value, 'abc')
  assert.equal(done.variables.find((v) => v.key === 'status')!.value, 'complete')
})
test('separate sends can reuse session cookies', async (t) => {
  const { url: origin } = await serve(t, (req, res) => {
    res.setHeader('Set-Cookie', 'example=hello; Path=/; HttpOnly')
    res.end(req.headers.cookie || 'empty')
  })
  const collection = importFile({
    info: { name: 'Cookie test' },
    item: [{ name: 'Ping', request: origin }],
  })
  const { cookies } = await execute({ collection }, (r) => assert.equal(r.body, 'empty'))
  await execute({ collection, cookies }, (r) => assert.match(r.body, /example=hello/))
})
test('resolves dynamic variables and the uuid alias on each iteration', async (t) => {
  const { url: origin } = await serve(t, async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    res.end(JSON.stringify({ url: req.url, body }))
  })
  const collection = importFile({
    info: { name: 'Random' },
    item: [
      {
        name: 'Generate',
        request: {
          method: 'POST',
          url: origin + '/{{$uuid}}?when={{$timestamp}}',
          body: {
            mode: 'raw',
            raw: '{"id":"{{$uuid}}","other":"{{$randomUUID}}","name":"{{$randomFirstName}}","time":"{{$isoTimestamp}}","count":{{$randomInt}}}',
          },
        },
        event: [
          {
            listen: 'test',
            script: {
              exec: [
                'pm.test("UUID alias works in scripts", () => pm.expect(pm.variables.replaceIn("{{$uuid}}")).to.match(/^[a-f0-9-]{36}$/))',
              ],
            },
          },
        ],
      },
    ],
  })
  const results: Result[] = []
  await execute({ collection, iterations: 2 }, (r) => results.push(r))
  assert.equal(results.length, 2)
  const uuids = new Set()
  for (const result of results) {
    const { url, body } = JSON.parse(result.body)
    const [path, query] = url.slice(1).split('?')
    assert.match(query, /^when=\d{10}$/)
    const obj = JSON.parse(body)
    for (const id of [path, obj.id, obj.other]) {
      assert.match(id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/)
      uuids.add(id)
    }
    assert.ok(obj.name && !obj.name.includes('{{'))
    assert.ok(Number.isInteger(obj.count))
    assert.ok(Date.parse(obj.time))
    assert.ok(result.tests[0].passed, result.tests[0].error)
  }
  assert.equal(uuids.size, 6)
  assert.match(collection.item![0].request!.url, /\{\{\$uuid\}\}/)
})

test('runner keeps resolved details only for failures, including failed tests on a 200', async (t) => {
  const { url: origin } = await serve(t, (req, res) => {
    res.setHeader('X-Result', 'visible')
    res.statusCode = req.url === '/2' ? 404 : 200
    res.end('reply ' + req.url)
  })
  const collection = importFile({
    info: { name: 'Run details' },
    item: [
      {
        name: 'Request',
        request: {
          method: 'POST',
          url: origin + '/{{id}}',
          body: { mode: 'raw', raw: 'payload {{id}}' },
        },
        event: [
          {
            listen: 'prerequest',
            script: {
              exec: ['pm.request.headers.upsert({key:"X-Row", value:String(pm.info.iteration)})'],
            },
          },
          {
            listen: 'test',
            script: {
              exec: [
                'pm.test("not second", () => pm.expect(pm.info.iteration).not.to.equal(1))',
                'pm.sendRequest("' + origin + '/secondary", () => {})',
              ],
            },
          },
        ],
      },
    ],
  })
  const results: Result[] = []
  await execute(
    {
      collection,
      iterations: 3,
      data: [{ id: 0 }, { id: 1 }, { id: 2 }],
      runDetails: { request: 'failed', response: 'failed' },
    },
    (r) => results.push(r),
  )
  const [ok, assertion, http] = results
  assert.equal(ok.requestDetails, undefined)
  assert.equal(ok.responseHidden, true)
  assert.deepEqual(ok.headers, [])
  assert.equal(ok.body, '')
  assert.equal(ok.tests[0].passed, true)
  assert.equal(assertion.code, 200)
  assert.equal(assertion.tests[0].passed, false)
  assert.ok(assertion.requestDetails)
  assert.equal(assertion.requestDetails.body, 'payload 1')
  assert.equal(assertion.requestDetails.headers.find((h) => h.key.toLowerCase() === 'x-row')!.value, '1')
  assert.equal(assertion.body, 'reply /1')
  assert.equal(http.code, 404)
  assert.equal(http.requestDetails!.body, 'payload 2')
  assert.equal(http.body, 'reply /2')
  assert.equal(http.headers.find((h) => h.key.toLowerCase() === 'x-result')!.value, 'visible')
})

test('runner body limit keeps headers and test outcomes without limiting normal sends', async (t) => {
  const large = 'ü'.repeat(150 * 1024)
  const { url: origin } = await serve(t, (req, res) => {
    req.resume()
    res.end(large)
  })
  const collection = importFile({
    info: { name: 'Limit' },
    item: [
      {
        name: 'Big',
        request: {
          method: 'POST',
          url: origin,
          header: [{ key: 'X-Test', value: 'kept' }],
          body: { mode: 'raw', raw: large },
        },
        event: [
          {
            listen: 'test',
            script: {
              exec: [
                'pm.test("full body", () => pm.expect(pm.response.text().length).to.equal(153600))',
              ],
            },
          },
        ],
      },
    ],
  })
  const results: Result[] = []
  await execute({ collection, runDetails: { request: 'all', response: 'all' } }, (r) => results.push(r))
  await execute({ collection }, (r) => results.push(r))
  const [run, single] = results
  assert.equal(run.tests[0].passed, true)
  assert.ok(run.requestDetails)
  assert.equal(run.requestDetails.body, null)
  assert.ok(run.requestDetails.headers.some((h) => h.key.toLowerCase() === 'x-test'))
  assert.equal(run.bodyOmitted, true)
  assert.equal(run.body, '')
  assert.equal(run.bytes, 300 * 1024)
  assert.ok(run.headers.length)
  assert.equal(single.requestDetails, undefined)
  assert.equal(single.body, large)
})
