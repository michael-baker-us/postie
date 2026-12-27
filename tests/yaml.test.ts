import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { encode, decode } from '../server/yaml.ts'
import { storage } from '../server/storage.ts'
import { workspaces } from '../server/workspaces.ts'
import { tempDirectory } from './fixtures.ts'

function write(root: string, file: string, text: string) {
  const path = join(root, file)
  fs.mkdirSync(join(path, '..'), { recursive: true })
  fs.writeFileSync(path, text)
}

test('YAML preserves imported events without scripts alongside executable events', () => {
  const value = {
    event: [
      { listen: 'test', disabled: true },
      { listen: 'prerequest', script: { exec: ['// first', '// second'] } },
    ],
  }
  const snapshot = structuredClone(value)
  const text = encode(value)
  assert.deepEqual(value, snapshot)
  assert.deepEqual(decode(text, 'events.yaml'), snapshot)
})

test('upgrades managed files in every workspace and resumes interrupted conversions', (t) => {
  const root = tempDirectory(t)
  const child = join(root, 'workspaces', 'orders')
  const request = {
    id: 'r',
    name: 'List',
    request: { method: 'GET', url: '{{baseUrl}}/orders' },
    event: [
      {
        listen: 'test',
        script: { exec: ['pm.test("OK", () => {', '  pm.response.to.be.ok', '})', ''] },
      },
    ],
  }
  const env = {
    id: 'e',
    name: 'Dev',
    values: ['007', 'null', 'false', '1e3', '2026-01-01', '', '{{token}}'].map((value, i) => ({
      key: String(i),
      value,
      enabled: true,
    })),
  }
  write(root, '_workspace.json', '{"id":"default","name":"Main"}')
  write(root, 'collections/_order.json', '["c"]')
  write(root, 'collections/api/_collection.json', '{"id":"c","name":"API","order":["f"]}')
  write(root, 'collections/api/public/_folder.json', '{"id":"f","name":"Public","order":["r"]}')
  const file = 'collections/api/public/list.request'
  write(root, file + '.json', JSON.stringify(request))
  write(root, 'environments/dev.environment.json', JSON.stringify(env))
  write(root, 'collections/_order.yaml', '# already converted\n- c\n')
  write(root, 'collections/api/public/fixture.json', 'unrelated')
  write(root, 'collections/other/unmanaged.request.json', 'unrelated')
  write(child, '_workspace.json', '{"id":"orders","name":"Orders"}')
  write(child, 'collections/private/_collection.json', '{"id":"p","name":"Private"}')
  assert.throws(() => storage(root, { readOnly: true }).load(), /Start Postie/)
  assert.ok(fs.existsSync(join(root, file + '.json')))
  const spaces = workspaces(root)
  const data = spaces.open().load()
  assert.equal(data.workspaceName, 'Main')
  assert.deepEqual(data.collections[0].item![0].item, [request])
  assert.deepEqual(data.environments, [env])
  assert.equal(spaces.open('orders').load().collections[0].id, 'p')
  assert.match(fs.readFileSync(join(root, file + '.yaml'), 'utf8'), /source: \|\n/)
  assert.equal(
    fs.readFileSync(join(root, 'collections/_order.yaml'), 'utf8'),
    '# already converted\n- c\n',
  )
  assert.deepEqual(
    fs
      .readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.json'))
      .sort(),
    ['collections/api/public/fixture.json', 'collections/other/unmanaged.request.json'],
  )
  assert.deepEqual(storage(root, { readOnly: true }).load().environments, [env])
})

test('conflicts, symlinks and unreadable data leave the JSON sources intact', (t) => {
  const root = tempDirectory(t)
  write(root, '_workspace.json', '{"id":"default","name":"Main"}')
  write(root, 'collections/_order.json', 'invalid')
  assert.throws(() => storage(root), /Invalid workspace JSON/)
  write(root, 'collections/_order.json', '[]')
  const target = join(root, 'collections/_order.yaml')
  fs.symlinkSync(join(root, '_workspace.json'), target)
  assert.throws(() => storage(root), /Invalid migration target/)
  fs.unlinkSync(target)
  fs.writeFileSync(target, '- conflicting-id')
  assert.throws(() => storage(root), /content differs/)
  assert.equal(fs.readFileSync(target, 'utf8'), '- conflicting-id')
  assert.equal(fs.readFileSync(join(root, 'collections/_order.json'), 'utf8'), '[]')
  assert.ok(!fs.existsSync(join(root, '_workspace.yaml')))
  fs.unlinkSync(target)
  write(root, 'workspaces/broken/_workspace.json', '{')
  const spaces = workspaces(root)
  assert.match(spaces.list()[1].error!, /Invalid workspace JSON/)
  assert.equal(spaces.open().load().workspaceName, 'Main')
})

test('YAML preserves script formats, raw bodies and comments on untouched files', (t) => {
  const root = tempDirectory(t)
  const db = storage(root)
  const data = db.load()
  const collection = data.collections[0]
  const body = '{\n  "token": "{{token}}"\n}\n'
  const scripts = [
    { exec: ['first', 'second'] },
    { exec: 'first\nsecond' },
    { exec: [] },
    { exec: ['one\ntwo'] },
    { exec: ['one'], source: 'other' },
  ]
  collection.event = scripts.map((script) => ({ listen: 'test', script }))
  collection.item![0].item![0].request!.body = { mode: 'raw', raw: body }
  collection.item![0].item![1].request!.body = { mode: 'raw', raw: '  \n \n' }
  db.save(data)
  assert.deepEqual(db.load().collections, data.collections)
  assert.deepEqual(scripts[0], { exec: ['first', 'second'] })
  const file = join(root, 'collections/storefront-api/products/get-all-products.request.yaml')
  const text = '# Preserve this comment\n' + fs.readFileSync(file, 'utf8')
  assert.match(text, /raw: \|\n/)
  fs.writeFileSync(file, text)
  const edited = db.load()
  edited.environments[0].values!.push({ key: 'key', value: 'no' })
  db.save(edited)
  assert.equal(fs.readFileSync(file, 'utf8'), text)
  fs.writeFileSync(file, 'bad: [')
  assert.throws(db.load, /Invalid YAML in .*get-all-products.request.yaml/)
})
