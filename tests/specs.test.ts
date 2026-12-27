import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'vite'
import { workspaces } from '../server/workspaces.ts'
import { parseSpec } from '../server/openapi.ts'
import { tempDirectory } from './fixtures.ts'
import { toCollectionV2 } from '../server/collectionFormat.ts'

const vite = await createServer({
  server: { middlewareMode: true, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { inspect, example, resolve } = await vite.ssrLoadModule('/src/specs/openapi.ts')
const { makeRequest, makeCollection, serverBase } = await vite.ssrLoadModule('/src/specs/generate.ts')

const source = `# Keep comments
openapi: 3.1.0
info: {title: Product catalog, version: 1.0.0}
servers:
  - url: https://{stage}.example.org/api/
    variables:
      stage: {default: dev}
paths:
  /products/{id}:
    parameters:
      - {in: path, name: id, required: true, example: 20}
      - {in: query, name: currency, example: EUR}
    get:
      operationId: product
      tags: [Products, Read]
      parameters:
        - {in: query, name: currency, required: true, example: USD}
        - {in: query, name: limit, schema: {type: integer, default: 5}}
        - {$ref: '#/components/parameters/region'}
      responses:
        '200': {description: OK}
    put:
      tags: [Products]
      security: []
      requestBody:
        content:
          application/json:
            schema: {$ref: '#/components/schemas/Product'}
      responses: {}
security: [{token: []}]
components:
  securitySchemes:
    token: {type: http, scheme: bearer}
  parameters:
    region: {in: header, name: X-Region, required: true, example: US}
  schemas:
    Product:
      type: object
      properties:
        name: {type: string, example: Coffee}
        id: {type: integer, readOnly: true}
        category: {type: string, enum: [beverage, grocery]}
`

test('workspace spec files preserve the original, isolate changes and cannot overwrite or follow links', (t) => {
  const root = tempDirectory(t)
  const spaces = workspaces(root)
  const { specs, load, save } = spaces.open()
  const current = load()
  const first = specs({ action: 'import', source })
  assert.equal(first.file, 'product-catalog.openapi.yaml')
  const path = join(root, 'specs', first.file)
  assert.equal(fs.readFileSync(path, 'utf8'), source)
  const second = specs({ action: 'import', source: JSON.stringify(parseSpec(source)) })
  assert.ok(second.file.endsWith('.json'))
  assert.notEqual(specs({ action: 'import', source }).file, first.file)
  assert.equal(specs({ action: 'list' }).filter((s) => s.title === 'Product catalog').length, 3)
  assert.equal(specs({ action: 'search' }).find((s) => s.file === first.file)!.operations!.length, 2)
  assert.deepEqual(spaces.open(spaces.create('Other')).specs({ action: 'list' }), [])
  assert.equal(load().revision, current.revision)
  save(current)
  assert.equal(specs({ action: 'read', file: first.file }).source, source)
  assert.throws(() => specs({ action: 'delete', file: first.file, source: 'stale' }), /changed on disk/)
  assert.throws(() => specs({ action: 'read', file: '../specs/' + first.file }), /not found/)
  fs.symlinkSync(path, join(root, 'specs', 'alias.openapi.yaml'))
  assert.throws(() => specs({ action: 'read', file: 'alias.openapi.yaml' }), /not found/)
  specs({ action: 'delete', file: first.file, source })
  assert.equal(fs.existsSync(path), false)
  assert.equal(fs.existsSync(join(root, 'specs', second.file)), true)
})

test('operation conversion keeps server defaults, inheritance, optional rows and editable path variables', () => {
  const doc = parseSpec(source)
  const { operations, servers } = inspect(doc)
  assert.deepEqual(servers, ['https://dev.example.org/api/'])
  const draft = makeRequest(doc, operations[0], servers[0])
  assert.equal(draft.request.url, 'https://dev.example.org/api/products/:id?currency=USD')
  assert.equal(draft.params.length, 2)
  assert.equal(draft.params[1].value, '5')
  assert.equal(draft.params[1].disabled, true)
  assert.equal(draft.pathVariables[0].value, '20')
  assert.equal(draft.request.header[0].key, 'X-Region')
  assert.equal(draft.request.auth.bearer[0].value, '{{accessToken}}')
  const collection = makeCollection(doc, operations, servers[0])
  assert.equal(collection.item.length, 1)
  const [read, update] = collection.item[0].item
  assert.equal(read.request.url, '{{ProductcatalogBaseUrl}}/products/:id?currency=USD')
  assert.equal(update.request.auth.type, 'noauth')
  assert.deepEqual(JSON.parse(update.request.body.raw), { name: 'Coffee', category: 'beverage' })
  assert.equal(collection.variable[0].value, 'https://dev.example.org/api')
  assert.notEqual(read.id, draft.id)
  assert.equal(toCollectionV2(collection).item[0].item[0].request.url.variable[0].value, '20')
  assert.deepEqual(doc, parseSpec(source))
})

test('Swagger 2 form bodies, response models and API key placeholders', () => {
  const doc = {
    swagger: '2.0',
    info: { title: 'Orders' },
    schemes: ['http', 'https'],
    host: 'test.example.org',
    basePath: '/v2',
    securityDefinitions: { client: { type: 'apiKey', name: 'key', in: 'query' } },
    security: [{ client: [] }],
    paths: {
      '/orders': {
        post: {
          parameters: [{ in: 'formData', name: 'quantity', type: 'integer', default: 2 }],
          responses: { 201: { schema: { $ref: '#/definitions/Order' } } },
        },
      },
    },
    definitions: { Order: { type: 'string', example: 'Order placed' } },
  }
  const {
    operations: [op],
    servers,
  } = inspect(parseSpec(JSON.stringify(doc)))
  const entry = makeRequest(doc, op, servers[1])
  assert.equal(entry.request.url, 'https://test.example.org/v2/orders')
  assert.equal(entry.request.body.urlencoded[0].value, '2')
  assert.equal(entry.request.auth.apikey[1].value, '{{apiKey}}')
  assert.equal(example(doc, op.responses[201].content['application/json'], true), 'Order placed')
})

test('local pointer escaping, cycles, schema variants and offline reference warnings', () => {
  const doc = {
    openapi: '3.2.0',
    info: { title: 'Test' },
    paths: { '/search': { query: {}, additionalOperations: { COPY: {} } } },
    components: {
      schemas: {
        'a/~': { type: 'boolean' },
        loop: { type: 'object', properties: { child: { $ref: '#/components/schemas/loop' } } },
        unknown: { $ref: 'https://example.org/external' },
      },
    },
  }
  const spec = inspect(parseSpec(JSON.stringify(doc)))
  assert.deepEqual(
    spec.operations.map((o: { method: string }) => o.method),
    ['QUERY', 'COPY'],
  )
  assert.deepEqual(spec.unresolved, ['https://example.org/external'])
  assert.equal(resolve(doc, { $ref: '#/components/schemas/a~1~0' }).type, 'boolean')
  assert.ok(JSON.stringify(example(doc, { schema: doc.components.schemas.loop })).length < 200)
  assert.deepEqual(
    example(doc, {
      schema: {
        allOf: [
          { properties: { active: { type: 'boolean' } } },
          { properties: { qty: { oneOf: [{ type: 'integer' }] } } },
        ],
      },
    }),
    { active: false, qty: 0 },
  )
  assert.equal(serverBase('/api'), '{{baseUrl}}/api')
  for (const invalid of [
    '',
    '[]',
    'openapi: 1.0.0',
    'openapi: 3.0.0\ninfo: {title: Missing paths}',
    '{',
    'a: &ref [*ref]',
  ])
    assert.throws(() => parseSpec(invalid))
})

test('Petstore is seeded once, generates 19 local operations and stays removed after restart', (t) => {
  const root = tempDirectory(t)
  const { specs } = workspaces(root).open()
  const file = 'petstore.openapi.yaml'
  const { doc, source } = specs({ action: 'read', file })
  const { servers, operations, unresolved } = inspect(doc)
  assert.deepEqual(unresolved, [])
  assert.equal(operations.length, 19)
  const collection = makeCollection(doc, operations, servers[0])
  assert.deepEqual(
    collection.item.map((folder: { name: string }) => folder.name),
    ['pet', 'store', 'user'],
  )
  for (const folder of collection.item)
    for (const item of folder.item) {
      assert.match(item.request.url, /^\{\{postieOrigin\}\}\/demo\/petstore\//)
    }
  assert.deepEqual(
    workspaces(root)
      .open()
      .specs({ action: 'list' })
      .map((s) => s.file),
    [file],
  )
  specs({ action: 'delete', source, file })
  assert.deepEqual(workspaces(root).open().specs({ action: 'list' }), [])
})

test('webhooks and callbacks remain separate from outgoing collection requests', () => {
  const doc = parseSpec(
    JSON.stringify({
      openapi: '3.1.0',
      info: { title: 'Notifications', version: '1' },
      webhooks: {
        event: {
          post: { operationId: 'notification', responses: { 204: { description: 'Received' } } },
        },
      },
    }),
  )
  const { webhooks, operations } = inspect(doc)
  assert.deepEqual(operations, [])
  assert.equal(webhooks[0].operationId, 'notification')
  assert.equal(webhooks[0].responses[204].description, 'Received')
  assert.deepEqual(makeCollection(doc, operations, '/').item, [])
})

test('XML drafts honor schema names, attributes, array wrappers and escaping', () => {
  const schema = {
    type: 'object',
    xml: { name: 'item' },
    properties: {
      id: { type: 'integer', example: 42, xml: { attribute: true } },
      names: {
        type: 'array',
        xml: { wrapped: true },
        items: { type: 'string', xml: { name: 'name' }, example: 'A & <B>' },
      },
    },
  }
  const doc = {
    paths: { '/items': { post: { requestBody: { content: { 'application/xml': { schema } } } } } },
  }
  const draft = makeRequest(doc, inspect(doc).operations[0], '/')
  assert.equal(
    draft.request.body.raw,
    '<item id="42">\n  <names>\n    <name>A &amp; &lt;B&gt;</name>\n  </names>\n</item>',
  )
  assert.equal(draft.request.body.options.raw.language, 'xml')
})
