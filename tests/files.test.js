import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { slug, storage } from '../server/storage.js'
import { workspaces } from '../server/workspaces.js'
import { importFile, toCollectionV2 } from '../server/collectionFormat.js'
import { exportFile } from '../server/export.js'

function folder(t) {
  const root = fs.mkdtempSync(join(tmpdir(), 'postie-files-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return root
}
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
  assert.equal(item[0].request.url, '')
  assert.equal(item[1].request.header[0].value, 'yes')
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
  }
  const script = toCollectionV2(entry).event[0].script.exec.join('\n')
  assert.match(script, /pm.response.text/)
  assert.doesNotMatch(script, /response.json/)
  entry.captures[0].source = { kind: 'unsupported' }
  assert.throws(() => toCollectionV2(entry), /Unknown response variable source/)
  const values = [
    { key: 'postieOrigin', value: 'custom' },
    { key: 'ref', value: '{{postieOrigin}}' },
  ]
  assert.deepEqual(
    exportFile({ name: 'local', values }, 'localhost').data.values.map((v) => v.value),
    ['custom', '{{postieOrigin}}'],
  )
})
test('storage validates metadata, directories, and all destinations before replacing files', (t) => {
  const root = folder(t),
    db = storage(root, { seedSamples: false })
  const collection = join(root, 'collections', 'test')
  fs.mkdirSync(collection)
  assert.deepEqual(db.load().collections, [])
  const file = join(collection, '_collection.json')
  fs.writeFileSync(file, '{"order":{}}')
  assert.throws(db.load, /array of IDs/)
  fs.unlinkSync(file)
  fs.symlinkSync(join(root, '.gitignore'), file)
  assert.throws(db.load, /Invalid metadata/)
  fs.unlinkSync(file)
  fs.symlinkSync(root, join(collection, 'link'), 'dir')
  fs.writeFileSync(file, '{}')
  assert.throws(db.load, /Symlinks/)
  fs.rmSync(collection, { recursive: true })
  const data = db.load()
  const c = { id: 'id', name: 'Test', item: [] }
  const save = (...collections) => db.save({ ...data, collections })
  assert.equal(slug('!'), 'untitled')
  assert.throws(() => save(c, c), /duplicate ID/)
  assert.throws(() => save({ ...c, item: [{ id: 'bad', name: 'Test' }] }), /Missing request/)
  fs.writeFileSync(collection, 'occupied')
  assert.throws(() => save(c), /Invalid directory/)
  fs.unlinkSync(collection)
  const env = join(root, 'environments', 'test.environment.json')
  fs.mkdirSync(env)
  assert.throws(
    () => db.save({ ...data, environments: [{ name: 'Test', id: 'env', values: [] }] }),
    /File already exists/,
  )
  assert.ok(fs.statSync(env).isDirectory())
  fs.rmSync(join(root, 'environments'), { recursive: true })
  assert.throws(db.load, /Invalid workspace directory/)
  fs.symlinkSync(root, join(root, 'environments'), 'dir')
  assert.throws(() => storage(root), /Invalid workspace directory/)
})
test('partial workspaces seed only the missing directory and discovery skips unrelated files', (t) => {
  for (const dir of ['collections', 'environments']) {
    const root = folder(t)
    fs.mkdirSync(join(root, dir))
    const spaces = workspaces(root)
    const data = spaces.open().load()
    assert.equal(data[dir].length, 0)
    assert.throws(() => spaces.create(null), /workspace name/)
    assert.throws(() => spaces.create('x'.repeat(81)), /workspace name/)
    const child = join(root, 'workspaces', 'other')
    fs.mkdirSync(child, { recursive: true })
    assert.equal(spaces.list().length, 1)
    fs.writeFileSync(join(child, '_workspace.json'), '{"id":2,"name":false}')
    assert.match(spaces.list()[1].error, /Invalid workspace/)
  }
})
