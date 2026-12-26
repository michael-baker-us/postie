import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { storage } from '../server/storage.js'
import { importFile } from '../server/collectionFormat.js'
import { exportFile } from '../server/export.js'
import { execute } from '../server/run.js'

function setup(t) {
  const root = fs.mkdtempSync(join(tmpdir(), 'postie-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return { root, db: storage(root) }
}
const store = (data) => data.collections.find((c) => c.id === 'store')
const products = (data) => store(data).item[0]
function snapshot(root) {
  return new Map(
    fs
      .readdirSync(root, { recursive: true })
      .filter((f) => f.endsWith('.json'))
      .map((f) => [f, fs.statSync(join(root, f)).ino]),
  )
}
test('editing a request only writes that file and a competing save cannot overwrite it', (t) => {
  const { root, db } = setup(t)
  const before = snapshot(root)
  const changes = db.load(),
    stale = db.load()
  products(changes).item[0].request.header.push({ key: 'X-Example', value: 'test' })
  db.save(changes)
  const after = snapshot(root)
  assert.deepEqual(
    [...before.keys()].filter((f) => before.get(f) !== after.get(f)),
    ['collections/storefront-api/products/get-all-products.request.json'],
  )
  assert.throws(() => db.save(stale), /changed on disk/)
  assert.equal(products(db.load()).item[0].request.header.at(-1).value, 'test')
})
test('collection reordering persists in one file and legacy workspaces upgrade on reorder', (t) => {
  const { root, db } = setup(t)
  const orderFile = join('collections', '_order.json')
  fs.unlinkSync(join(root, orderFile))
  const legacy = db.load()
  assert.equal(legacy.collections[0].id, 'store')
  products(legacy).item.reverse()
  db.save(legacy)
  assert.equal(fs.existsSync(join(root, orderFile)), false)
  const before = snapshot(root)
  const next = db.load()
  next.collections.reverse()
  db.save(next)
  assert.deepEqual(db.load().collections, next.collections)
  const after = snapshot(root)
  assert.deepEqual(
    [...after.keys()].filter((f) => before.get(f) !== after.get(f)),
    [orderFile],
  )
  assert.throws(() => db.save(next), /changed on disk/)
})
test('moving a collection into a folder and back preserves files, scope and export metadata', (t) => {
  const { root, db } = setup(t)
  const before = db.load()
  const child = before.collections.find((c) => c.id === 'payments')
  child.info = { name: child.name, description: 'API details' }
  child.variable = [{ key: 'tenant', value: 'child' }]
  child.event = [{ listen: 'test', script: { exec: ['pm.test("response", () => {})'] } }]
  child.auth = { type: 'noauth' }
  store(before).variable = [{ key: 'tenant', value: 'parent' }]
  db.save(before)
  const standalone = exportFile(child).data
  const nested = db.load()
  products(nested).item.push(
    nested.collections.splice(
      nested.collections.findIndex((c) => c.id === child.id),
      1,
    )[0],
  )
  db.save(nested)
  const path = join(root, 'collections/storefront-api/products/payments-api')
  assert.ok(fs.existsSync(join(path, '_folder.json')))
  assert.ok(fs.existsSync(join(path, 'list-payments.request.json')))
  assert.ok(!fs.existsSync(join(root, 'collections/payments-api')))
  const moved = db.load()
  const exported = exportFile(store(moved)).data
  const folder = exported.item[0].item.at(-1)
  assert.equal(folder.id, child.id)
  assert.equal(folder.info, undefined)
  assert.equal(folder.variable, undefined)
  assert.deepEqual(exported.variable, store(before).variable)
  assert.deepEqual(folder.event, child.event)
  assert.deepEqual(folder.auth, child.auth)
  moved.collections.push(products(moved).item.pop())
  db.save(moved)
  assert.ok(!fs.existsSync(path))
  assert.ok(fs.existsSync(join(root, 'collections/payments-api/_collection.json')))
  assert.deepEqual(exportFile(db.load().collections.at(-1)).data, standalone)
})
test('round trips nested folders, duplicate names, ordering and removal', (t) => {
  const { db, root } = setup(t)
  const data = db.load()
  const folder = products(data)
  folder.item.reverse()
  folder.item.unshift({ ...folder.item[0], id: 'second' })
  folder.name = '../Renamed'
  db.save(data)
  assert.deepEqual(products(db.load()), folder)
  assert.ok(
    fs.existsSync(join(root, 'collections/storefront-api/renamed/delete-product-2.request.json')),
  )
  const next = db.load()
  store(next).item.shift()
  db.save(next)
  assert.equal(fs.existsSync(join(root, 'collections/storefront-api/renamed')), false)
})
test('imports raw URL, path variables, disabled rows, v2 auth and environment values', () => {
  const c = importFile({
    info: { name: 'Example' },
    item: [
      {
        name: 'Lookup',
        request: {
          auth: { type: 'basic', basic: { username: 'api', password: '{{password}}' } },
          url: {
            raw: '{{host}}/items/:id?q=1',
            variable: [{ key: 'id', value: '2' }],
            query: [
              { key: 'q', value: '1' },
              { key: 'p', value: '2', disabled: true },
            ],
          },
        },
      },
    ],
  })
  assert.equal(c.item[0].request.url, '{{host}}/items/:id?q=1')
  assert.equal(c.item[0].pathVariables[0].key, 'id')
  assert.ok(c.item[0].params[1].disabled)
  assert.equal(c.item[0].request.auth.basic[0].value, 'api')
  assert.ok(importFile({ name: 'Test', values: [{ key: 'token', enabled: false }] }).values[0].disabled)
  assert.throws(() => importFile({}), /v2 collection or environment JSON file/)
})
test('runs imported collection and folder scripts with data, auth, logs and assertion failures', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json')
    res.end(
      JSON.stringify({
        url: req.url,
        auth: req.headers.authorization,
        iteration: req.headers['x-iteration'],
      }),
    )
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const event = (listen, ...exec) => ({ listen, script: { type: 'text/javascript', exec } })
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
    values: [{ key: 'host', value: 'http://127.0.0.1:' + server.address().port }],
  })
  const results = []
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
  assert.equal(done.values.find((v) => v.key === 'token').value, 'abc')
  assert.equal(done.variables.find((v) => v.key === 'status').value, 'complete')
})
test('separate sends can reuse session cookies', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('Set-Cookie', 'example=hello; Path=/; HttpOnly')
    res.end(req.headers.cookie || 'empty')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const collection = importFile({
    info: { name: 'Cookie test' },
    item: [{ name: 'Ping', request: 'http://127.0.0.1:' + server.address().port }],
  })
  const { cookies } = await execute({ collection }, (r) => assert.equal(r.body, 'empty'))
  await execute({ collection, cookies }, (r) => assert.match(r.body, /example=hello/))
})
test('resolves dynamic variables and the uuid alias on each iteration', async (t) => {
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    res.end(JSON.stringify({ url: req.url, body }))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const collection = importFile({
    info: { name: 'Random' },
    item: [
      {
        name: 'Generate',
        request: {
          method: 'POST',
          url: 'http://127.0.0.1:' + server.address().port + '/{{$uuid}}?when={{$timestamp}}',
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
  const results = []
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
  assert.match(collection.item[0].request.url, /\{\{\$uuid\}\}/)
})

test('runner keeps resolved details only for failures, including failed tests on a 200', async (t) => {
  const server = createServer((req, res) => {
    res.setHeader('X-Result', 'visible')
    res.statusCode = req.url === '/2' ? 404 : 200
    res.end('reply ' + req.url)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const collection = importFile({
    info: { name: 'Run details' },
    item: [
      {
        name: 'Request',
        request: {
          method: 'POST',
          url: 'http://127.0.0.1:' + server.address().port + '/{{id}}',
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
                'pm.sendRequest("http://127.0.0.1:' + server.address().port + '/secondary", () => {})',
              ],
            },
          },
        ],
      },
    ],
  })
  const results = []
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
  assert.equal(assertion.requestDetails.body, 'payload 1')
  assert.equal(assertion.requestDetails.headers.find((h) => h.key.toLowerCase() === 'x-row').value, '1')
  assert.equal(assertion.body, 'reply /1')
  assert.equal(http.code, 404)
  assert.equal(http.requestDetails.body, 'payload 2')
  assert.equal(http.body, 'reply /2')
  assert.equal(http.headers.find((h) => h.key.toLowerCase() === 'x-result').value, 'visible')
})

test('runner body limit keeps headers and test outcomes without limiting normal sends', async (t) => {
  const large = 'ü'.repeat(150 * 1024)
  const server = createServer((req, res) => {
    req.resume()
    res.end(large)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const collection = importFile({
    info: { name: 'Limit' },
    item: [
      {
        name: 'Big',
        request: {
          method: 'POST',
          url: 'http://127.0.0.1:' + server.address().port,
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
  const results = []
  await execute({ collection, runDetails: { request: 'all', response: 'all' } }, (r) => results.push(r))
  await execute({ collection }, (r) => results.push(r))
  const [run, single] = results
  assert.equal(run.tests[0].passed, true)
  assert.equal(run.requestDetails.body, null)
  assert.ok(run.requestDetails.headers.some((h) => h.key.toLowerCase() === 'x-test'))
  assert.equal(run.bodyOmitted, true)
  assert.equal(run.body, '')
  assert.equal(run.bytes, 300 * 1024)
  assert.ok(run.headers.length)
  assert.equal(single.requestDetails, undefined)
  assert.equal(single.body, large)
})
