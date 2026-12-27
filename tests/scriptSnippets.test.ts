import type { Entry, RequestBody } from '../src/model.ts'
import type { WorkerInput } from '../shared/contracts.ts'
import type { Result } from '../src/model.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'vite'
import { execute } from '../server/run.ts'
import { serve } from './fixtures.ts'

const vite = await createServer({
  server: { middlewareMode: true, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { preRequest } = await vite.ssrLoadModule('/src/editor/snippets/preRequest.ts')
const { postResponse } = await vite.ssrLoadModule('/src/editor/snippets/postResponse.ts')
await vite.close()

function scripts(listen: string, names: string[]) {
  const groups = listen === 'test' ? postResponse : preRequest
  const code = Object.assign({}, ...Object.values(groups))
  return {
    listen,
    script: {
      type: 'text/javascript',
      exec: names
        .map((name) => {
          assert.ok(code[name], name)
          return code[name]
        })
        .join('\n\n')
        .split('\n'),
    },
  }
}

function item(id: string, url: string, pre: string[] = [], post: string[] = [], body?: RequestBody) {
  return {
    id,
    name: id,
    request: { method: body ? 'POST' : 'GET', url, header: [], body },
    event: [scripts('prerequest', pre), scripts('test', post)],
  }
}

async function run(items: Entry[], options: Partial<WorkerInput> = {}) {
  const results: Result[] = []
  const done = await execute(
    { collection: { name: 'Snippet demo', id: 'demo', item: items }, ...options },
    (r) => results.push(r),
  )
  for (const r of results) assert.equal(r.error, undefined, r.name + ': ' + r.error)
  return { results, done }
}

test('request snippets generate real payloads, set headers, pass data and validate response formats', async (t) => {
  const requests: { headers: import('node:http').IncomingHttpHeaders; body: string; path?: string }[] =
    []
  const uuid = 'ffb629be-d02a-4683-911c-33d505e00555'
  const { url } = await serve(t, async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    requests.push({ headers: req.headers, body, path: req.url })
    const responses: Record<string, [number, string, string]> = {
      '/csv': [200, 'text/csv', 'id,name\r\n2,"Pouch, blue"'],
      '/html': [200, 'text/html', '<title>Postie</title>'],
      '/xml': [200, 'application/xml', '<product><id>2</id></product>'],
      '/text': [200, 'text/plain', 'OK ' + uuid],
      '/ndjson': [200, 'application/x-ndjson', '{"ok":true}\n{"ok":true}'],
      '/empty': [204, 'text/plain', ''],
      '/created': [201, 'application/json', '{}'],
    }
    const [status, type, value] = responses[req.url!] || [
      200,
      'application/json; charset=utf-8',
      JSON.stringify({
        id: 2,
        name: 'Headphones',
        data: [{ id: 2, category: 'Electronics', price: 99 }],
        access_token: 'temporary',
      }),
    ]
    res.writeHead(status, {
      'Content-Type': type,
      'Set-Cookie': 'session=abc; Path=/',
      ETag: '"v1"',
      'X-Request-ID': uuid,
      Location: '/created',
    })
    res.end(value)
  })
  const names = Object.keys(preRequest['Raw body · use {{payload}}'])
  const { results, done } = await run(
    [
      item('skip', url, ['Skip if a variable is missing']),
      item('disabled', url, ['Skip disabled data rows']),
      item(
        'main',
        url,
        [
          ...Object.keys(preRequest['Variables & data']),
          'Add request ID header',
          'Set a query parameter',
          'Accept multiple content types',
          'Wait before sending',
        ],
        [
          'Check status 200',
          'Check any successful status',
          'Check status from runner data',
          'Check response time',
          ...Object.keys(postResponse['Headers & cookies']),
          'Check JSON body',
          'Check a JSON field',
          'Check a JSON array',
          'Check JSON schema',
          'Compare with a saved ID',
          'Check GraphQL errors',
          'Save a JSON ID',
          'Save a matching item from an array',
          'Save a token for this run',
          'Save an ETag',
        ],
      ),
      item(
        'created',
        url + '/created',
        ['Use a bearer token', 'Send a saved ETag'],
        ['Check allowed status codes', 'Save a Location header'],
      ),
      item(
        'csv',
        url + '/csv',
        [],
        ['Validate body by content type', 'Check CSV columns and rows', 'Save the first CSV ID'],
      ),
      item('xml', url + '/xml', [], ['Validate body by content type', 'Check XML body']),
      item('html', url + '/html', [], ['Validate body by content type', 'Check HTML selector']),
      item(
        'text',
        url + '/text',
        [],
        ['Validate body by content type', 'Check plain text', 'Check text with a regular expression'],
      ),
      item('lines', url + '/ndjson', [], ['Check newline-delimited JSON']),
      item('empty', url + '/empty', [], ['Check empty response']),
      ...names.map((name, i) => item('body' + i, url, [name], [], { mode: 'raw', raw: '{{payload}}' })),
    ],
    { data: [{ enabled: 'false', id: 2, expectedStatus: 200 }] },
  )
  assert.deepEqual(
    results.flatMap((r) => r.tests.filter((a) => !a.passed)),
    [],
  )
  assert.deepEqual(
    results.filter((r) => r.skipped).map((r) => r.id),
    ['skip', 'disabled'],
  )
  assert.equal(requests[0].path, '/?page=1')
  assert.match(requests[0].headers.accept!, /text\/csv/)
  assert.equal(requests[0].headers['x-request-id']!.length, 36)
  assert.equal(requests[1].headers.authorization, 'Bearer temporary')
  assert.equal(requests[1].headers['if-none-match'], '"v1"')
  assert.equal(done.variables.find((v) => v.key === 'productId')!.value, '2')
  assert.ok(!JSON.stringify(done).includes('temporary'))
  const payloads = requests.slice(-names.length)
  assert.deepEqual(
    payloads.map((r) => r.headers['content-type']),
    [
      'application/json',
      'text/csv',
      'application/xml',
      'application/x-www-form-urlencoded',
      'application/json',
      'text/plain',
    ],
  )
  const [json, csv, xml, form, graphql, text] = payloads.map((r) => r.body)
  assert.equal(JSON.parse(json).price, 24.99)
  assert.equal(csv, 'id,name\r\n1,"Canvas Pouch"')
  assert.match(xml, /^<product><id>.+<\/id><\/product>$/)
  assert.equal(form, 'name=Canvas%20Pouch')
  assert.equal(JSON.parse(graphql).variables.id, 2)
  assert.match(text, /^Message /)
})

test('flow snippets retry reads, poll, paginate and branch in a custom runner order', async (t) => {
  const calls: string[] = []
  const { url } = await serve(t, (req, res) => {
    const path = req.url!
    const first = !calls.includes(path)
    calls.push(path)
    if (path === '/retry' && first) res.writeHead(503, { 'Retry-After': '0' })
    if (path === '/async' && first) res.statusCode = 202
    if (path === '/jump') res.statusCode = 201
    if (path === '/stop') res.statusCode = 400
    res.end(
      JSON.stringify({
        status: first ? 'pending' : 'ready',
        nextCursor: path === '/page?cursor=' ? 'next' : null,
      }),
    )
  })
  const steps = [
    ['retry', 'Retry transient HTTP errors'],
    ['async', 'Poll while HTTP status is 202'],
    ['poll', 'Poll until a JSON condition matches'],
    ['page?cursor={{cursor}}', 'Follow paginated JSON results'],
    ['jump', 'Branch to another request'],
    ['ignored'],
    ['stop', 'Stop iteration on HTTP error'],
    ['ignored2'],
  ]
  const items = steps.map(([path, script], i) =>
    item('r' + i, url + '/' + path, [], script ? [script] : []),
  )
  const { results } = await run([...items].reverse(), {
    runOrder: items.map((i) => i.id),
    environment: {
      id: 'test',
      name: 'Test',
      values: [
        { key: 'nextRequest', value: 'r6' },
        { key: 'cursor', value: '' },
      ],
    },
  })
  assert.deepEqual(calls, [
    '/retry',
    '/retry',
    '/async',
    '/async',
    '/poll',
    '/poll',
    '/page?cursor=',
    '/page?cursor=next',
    '/jump',
    '/stop',
  ])
  assert.equal(results.filter((r) => r.logs.length).length, 3)
  assert.ok(results.flatMap((r) => r.tests).every((a) => a.passed))
})

test('retry respects Retry-After, skips writes and stops after three retries per iteration', async (t) => {
  const { url } = await serve(t, (req, res) => {
    res.writeHead(429, { 'Retry-After': req.url === '/long' ? '60' : '0' })
    res.end()
  })
  const retry = ['Retry transient HTTP errors']
  const { results } = await run(
    [
      item('write', url, [], retry, { mode: 'raw', raw: 'x' }),
      item('limited', url, [], retry),
      item('unreachable', url),
    ],
    { iterations: 2 },
  )
  assert.deepEqual(
    results.map((r) => r.id),
    Array(2).fill(['write', 'limited', 'limited', 'limited', 'limited']).flat(),
  )
  assert.match(results.at(-1)!.tests[0].error!, /limit reached/)
  const long = await run([item('wait', url + '/long', [], retry)])
  assert.equal(long.results.length, 1)
  assert.match(long.results[0].tests[0].error!, /wait budget/)
})
