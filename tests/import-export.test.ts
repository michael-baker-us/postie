import type { Suite } from '../shared/contracts.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importFile, toCollectionV2 } from '../server/collectionFormat.ts'
import { exportFile } from '../server/export.ts'

test('imports tolerate sparse values and headers, and reject incomplete items and unsupported scopes', () => {
  const env = importFile({ _postman_variable_scope: 'environment', values: [{}] })
  assert.equal(env.name, 'Imported environment')
  assert.deepEqual(env.values, [{ key: '', value: '' }])
  assert.throws(() => importFile({ _postman_variable_scope: 'globals', values: [] }), /Select a v2/)
  const info = { name: 'API' }
  assert.throws(() => importFile({ info, item: [{}] }), /Missing request in Untitled/)
  const { item } = importFile({
    info,
    item: [{ request: {} }, { request: { url: 'https://example.test', header: 'X-Test: yes' } }],
  })
  assert.ok(item)
  assert.equal(item[0].request!.url, '')
  assert.equal(item[1].request!.header[0].value, 'yes')
  const csv = toCollectionV2({
    request: {
      method: 'POST',
      url: 'https://example.test',
      body: { mode: 'raw', raw: 'a,b', options: { raw: { language: 'csv' } } },
    },
  })
  assert.equal(csv.request.header[0].value, 'text/csv')
})
test('body and header captures export without JSON parsing and preserve explicit globals', () => {
  const entry = {
    request: { url: '{{postieOrigin}}' },
    captures: [{ source: { kind: 'body' }, scope: 'environment', key: 'all' }],
  } satisfies Suite
  const script = toCollectionV2(entry).event[0].script.exec.join('\n')
  assert.match(script, /pm.response.text/)
  assert.doesNotMatch(script, /response.json/)
  // @ts-expect-error Exercise validation of an unsupported capture from disk.
  entry.captures[0].source = { kind: 'unsupported' }
  assert.throws(() => toCollectionV2(entry), /Unknown response variable source/)
  const values = [
    { key: 'postieOrigin', value: 'custom' },
    { key: 'ref', value: '{{postieOrigin}}' },
  ]
  assert.deepEqual(
    exportFile({ name: 'local', values }, 'localhost').data.values.map(
      (v: { value: string }) => v.value,
    ),
    ['custom', '{{postieOrigin}}'],
  )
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
  assert.ok(c.item?.[0].request)
  assert.equal(c.item[0].request.url, '{{host}}/items/:id?q=1')
  assert.equal(c.item[0].pathVariables![0].key, 'id')
  assert.ok(c.item[0].params![1].disabled)
  assert.equal(c.item[0].request.auth!.basic[0].value, 'api')
  assert.ok(importFile({ name: 'Test', values: [{ key: 'token', enabled: false }] }).values![0].disabled)
  assert.throws(() => importFile({}), /v2 collection or environment JSON file/)
})
