import type { Entry, Row, RequestBody } from '../src/model.ts'
import type { Result } from '../src/model.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execute } from '../server/run.ts'
import { serve } from './fixtures.ts'

test('body formats, explicit overrides and disabled Content-Type reach the wire', async (t) => {
  const received: { type?: string; count: number; data: string }[] = []
  const { url } = await serve(t, async (req, res) => {
    let data = ''
    for await (const chunk of req) data += chunk
    received.push({
      type: req.headers['content-type'],
      count: req.headersDistinct['content-type']?.length || 0,
      data,
    })
    res.end('ok')
  })
  const raw = (language: string) => ({ mode: 'raw', raw: '{}', options: { raw: { language } } })
  const form = (mode: string) => ({
    mode,
    [mode]: [{ key: 'name', value: 'hello there', type: 'text' }],
  })
  const manual = { key: 'cOnTent-type', value: 'application/vnd.postie+json' }
  const expected: (string | RegExp | undefined)[] = []
  const item: Entry[] = []
  function add(
    body: RequestBody | undefined,
    expectedType: string | RegExp | undefined,
    header: Row[] = [],
    disabled = false,
  ) {
    item.push({
      id: 'req-' + item.length,
      name: 'Post ' + item.length,
      request: { method: 'POST', url, body, header },
      protocolProfileBehavior: { disabledSystemHeaders: { 'content-type': disabled } },
    })
    expected.push(expectedType)
  }
  add(undefined, undefined)
  for (const [language, type] of Object.entries({
    json: 'application/json',
    xml: 'application/xml',
    html: 'text/html',
    javascript: 'application/javascript',
    text: 'text/plain',
  }))
    add(raw(language), type)
  add(form('formdata'), /^multipart\/form-data; boundary=/)
  add(form('urlencoded'), 'application/x-www-form-urlencoded')
  for (const body of [raw('text'), form('urlencoded'), form('formdata')]) {
    add(body, manual.value, [manual])
    add(body, undefined, [], true)
  }
  add(raw('json'), 'application/json', [{ ...manual, disabled: true }])
  const csv = { ...raw('csv'), raw: 'id,name\r\n1,"Rivera, Jo"\r\n' }
  const csvIndex = item.length
  add(csv, 'text/csv')
  add(csv, manual.value, [manual])
  add(csv, undefined, [], true)
  add(csv, 'text/csv', [{ ...manual, disabled: true }])
  add({ ...csv, raw: '' }, undefined)
  const results: Result[] = []
  await execute({ collection: { name: 'Body', item } }, (r) => results.push(r))
  assert.equal(received.length, item.length, JSON.stringify(results.map((r) => r.error)))
  for (const [i, type] of expected.entries()) {
    const record = received[i]
    assert.equal(record.count, type ? 1 : 0, 'header count for request ' + i)
    if (type instanceof RegExp) {
      assert.ok(record.type)
      assert.match(record.type, type)
      assert.ok(record.data.includes('--' + record.type.split('boundary=')[1]))
    } else assert.equal(record.type, type, 'request ' + i)
  }
  assert.equal(received[7].data, 'name=hello%20there')
  assert.equal(received[csvIndex].data, csv.raw)
  assert.deepEqual(item[csvIndex].request!.header, [])
})
