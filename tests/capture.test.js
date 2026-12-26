import { resolveCapture } from '../server/resolveCapture.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execute } from '../server/run.js'
import { exportFile } from '../server/export.js'

test('capture rules update between requests, preserve custom tests and skip missing or failed responses', async (t) => {
  const key = 'x.y"]}; throw Error("unexpected") //'
  let calls = 0
  const server = createServer((req, res) => {
    const i = calls++
    if (i === 3) res.statusCode = 401
    if (i === 0 || i === 3) res.setHeader('X-Cursor', 'cursor-' + i)
    res.end(
      i === 1
        ? '{}'
        : i === 2
          ? 'not JSON'
          : JSON.stringify({
              data: [{ [key]: i, enabled: false }],
              nested: { ok: true },
            }),
    )
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const request = {
    id: 'fetch',
    name: 'Fetch',
    request: { method: 'GET', url },
    event: [
      {
        listen: 'test',
        script: { exec: ['pm.test("custom test", () => pm.expect(true).to.eql(true))'] },
      },
    ],
    captures: [
      { key: 'page', scope: 'environment', source: { kind: 'json', path: ['data', 0, key] } },
      { key: 'enabled', scope: 'environment', source: { kind: 'json', path: ['data', 0, 'enabled'] } },
      { key: 'nested', scope: 'environment', source: { kind: 'json', path: ['nested'] } },
      { key: 'cursor', scope: 'collection', source: { kind: 'header', header: 'X-Cursor' } },
    ],
  }
  const collection = { id: 'collection', name: 'Test', item: [request] }
  const { data } = exportFile(collection, url)
  assert.equal(data.item[0].captures, undefined)
  assert.equal(data.item[0].event.length, 2)
  assert.equal(request.event.length, 1)
  for (const suite of [collection, data]) {
    calls = 0
    const results = []
    const done = await execute({ collection: suite, origin: url, iterations: 4 }, (result) =>
      results.push(result),
    )
    assert.equal(results.length, 4)
    for (const result of results) {
      assert.equal(result.error, undefined)
      assert.equal(result.tests[0].passed, true)
    }
    const values = Object.fromEntries(done.values.map((v) => [v.key, v.value]))
    assert.deepEqual(values, { page: '0', enabled: 'false', nested: '{"ok":true}' })
    assert.equal(done.variables.find((v) => v.key === 'cursor')?.value, 'cursor-0')
  }
})

test('conditional captures follow matching items across reordered responses in live and exported runs', async (t) => {
  const condition = (path, op, value) => ({ path, op, value })
  const match = {
    at: 1,
    mode: 'all',
    pick: 'unique',
    conditions: [
      condition(['detail', 'label'], 'contains', 'blue'),
      condition(['enabled'], 'eq', 'true'),
      condition(['price'], 'lt', '100'),
    ],
  }
  const item = {
    id: 'fetch',
    name: 'Fetch',
    request: { method: 'GET' },
    captures: [
      {
        key: 'selected',
        scope: 'environment',
        source: { kind: 'json', path: ['items', 0, 'id'], match },
      },
      {
        key: 'whenReady',
        scope: 'collection',
        source: {
          kind: 'json',
          path: ['version'],
          match: {
            at: -1,
            mode: 'any',
            pick: 'unique',
            conditions: [condition(['approved'], 'eq', 'true'), condition(['status'], 'eq', 'ready')],
          },
        },
      },
    ],
  }
  const good = { id: 1, detail: { label: 'pale blue' }, enabled: true, price: 75 }
  const other = { ...good, id: 22, price: 150 }
  const responses = [
    { items: [good, other], version: 1, approved: true },
    { items: [other, { ...good, id: 2 }], version: 2, status: 'ready' },
    { items: [{ ...good, id: 3 }, good], version: 3 },
    { items: [other, { ...good, enabled: false }, { id: 4 }], version: 4 },
    { items: [{ ...good, id: null }], version: 5 },
  ]
  let index = 0
  const server = createServer((req, res) => res.end(JSON.stringify(responses[index++])))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  item.request.url = url
  const collection = { id: 'conditional', name: 'Conditions', item: [item] }
  const portable = exportFile(collection, url).data
  for (const suite of [collection, portable]) {
    index = 0
    const results = []
    const done = await execute({ origin: url, collection: suite, iterations: responses.length }, (r) =>
      results.push(r),
    )
    assert.equal(results.length, responses.length)
    for (const r of results) assert.equal(r.error, undefined)
    assert.equal(done.values.find((v) => v.key === 'selected')?.value, '2')
    assert.equal(done.variables.find((v) => v.key === 'whenReady')?.value, '2')
  }
})

test('array selection handles first, last, nested, empty and primitive matches', () => {
  const match = { at: 1, mode: 'all', pick: 'unique', conditions: [{ path: [], op: 'gte', value: '0' }] }
  const source = { kind: 'json', path: ['rows', 1], match }
  const body = { rows: [0, -1, 9] }
  assert.deepEqual(resolveCapture(body, source), { count: 2 })
  match.pick = 'first'
  assert.equal(resolveCapture(body, source).value, 0)
  match.pick = 'last'
  assert.equal(resolveCapture(body, source).value, 9)
  assert.equal(resolveCapture({}, source).count, 0)
  assert.equal(resolveCapture({ rows: [] }, source).count, 0)
  match.conditions = [
    { path: ['meta', 'name'], op: 'starts', value: 'A' },
    { path: ['deleted'], op: 'missing', value: '' },
  ]
  assert.equal(
    resolveCapture(
      {
        rows: [
          { meta: { name: 'A' }, deleted: true },
          { meta: { name: 'Ada' }, value: false },
        ],
      },
      { ...source, path: ['rows', 0, 'value'] },
    ).value,
    false,
  )
})

test('capture comparisons distinguish missing values, text, case, and finite numbers', () => {
  function matches(actual, op, value) {
    return resolveCapture(
      { actual, id: 5 },
      {
        path: ['id'],
        match: { at: -1, pick: 'unique', mode: 'any', conditions: [{ path: ['actual'], op, value }] },
      },
    ).value
  }
  for (const [actual, op, expected, passes] of [
    [false, 'exists', '', true],
    [null, 'missing', '', true],
    [undefined, 'eq', '', false],
    [{}, 'eq', '[object Object]', false],
    ['Abc', 'eq', 'abc', false],
    ['abc', 'ne', 'def', true],
    ['abc', 'contains', 'b', true],
    ['abc', 'ends', 'bc', true],
    ['42', 'gt', '3', true],
    [0, 'lt', '1', true],
    [3, 'lte', '3', true],
    [3, 'gte', '3', true],
    [3, 'unknown', '3', false],
    [2, 'gt', ' ', false],
    [' ', 'lt', '4', false],
    ['Infinity', 'gt', '0', false],
    [5, 'lt', 'invalid', false],
  ])
    assert.equal(matches(actual, op, expected), passes ? 5 : undefined, String(actual) + ' ' + op)
  assert.equal(resolveCapture({}, { path: ['toString'] }).value, undefined)
  assert.equal(resolveCapture({}, { path: [], match: { at: -1, conditions: [] } }).count, 0)
})
