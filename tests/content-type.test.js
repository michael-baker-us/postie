import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execute } from '../server/run.js'

test('body formats, explicit overrides and disabled Content-Type reach the wire', async (t) => {
  const received = []
  const server = createServer(async (req, res) => {
    let data = ''
    for await (const chunk of req) data += chunk
    received.push({
      type: req.headers['content-type'],
      count: req.headersDistinct['content-type']?.length || 0,
      data,
    })
    res.end('ok')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const raw = (language) => ({ mode: 'raw', raw: '{}', options: { raw: { language } } })
  const form = (mode) => ({ mode, [mode]: [{ key: 'name', value: 'hello there', type: 'text' }] })
  const manual = { key: 'cOnTent-type', value: 'application/vnd.postie+json' }
  const expected = []
  const item = []
  function add(body, expectedType, header = [], disabled = false) {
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
  const results = []
  await execute({ collection: { name: 'Body', item } }, (r) => results.push(r))
  assert.equal(received.length, item.length, JSON.stringify(results.map((r) => r.error)))
  for (const [i, type] of expected.entries()) {
    const record = received[i]
    assert.equal(record.count, type ? 1 : 0, 'header count for request ' + i)
    if (type instanceof RegExp) {
      assert.match(record.type, type)
      assert.ok(record.data.includes('--' + record.type.split('boundary=')[1]))
    } else assert.equal(record.type, type, 'request ' + i)
  }
  assert.equal(received[7].data, 'name=hello%20there')
  assert.equal(received[csvIndex].data, csv.raw)
  assert.deepEqual(item[csvIndex].request.header, [])
})
