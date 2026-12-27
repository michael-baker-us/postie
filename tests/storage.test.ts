import type { Entry } from '../src/model.ts'
import type { SaveWorkspace } from '../shared/contracts.ts'
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { slug, storage } from '../server/storage.ts'
import { exportFile } from '../server/export.ts'
import { tempDirectory } from './fixtures.ts'

function setup(t: TestContext) {
  const root = tempDirectory(t)
  return { root, db: storage(root) }
}
function folder(entry?: Entry) {
  assert.ok(entry?.item)
  return entry as Entry & { item: Entry[] }
}
const store = (data: SaveWorkspace) => folder(data.collections.find((c) => c.id === 'store'))
const products = (data: SaveWorkspace) => folder(store(data).item[0])
function snapshot(root: string) {
  return new Map(
    fs
      .readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.yaml'))
      .map((f) => [f, fs.statSync(join(root, f)).ino]),
  )
}
test('editing a request only writes that file and a competing save cannot overwrite it', (t) => {
  const { root, db } = setup(t)
  const before = snapshot(root)
  const changes = db.load(),
    stale = db.load()
  products(changes).item[0].request!.header.push({ key: 'X-Example', value: 'test' })
  db.save(changes)
  const after = snapshot(root)
  assert.deepEqual(
    [...before.keys()].filter((f) => before.get(f) !== after.get(f)),
    ['collections/storefront-api/products/get-all-products.request.yaml'],
  )
  assert.throws(() => db.save(stale), /changed on disk/)
  assert.equal(products(db.load()).item[0].request!.header.at(-1)!.value, 'test')
})
test('cached requests isolate drafts and detect external edits with the same size and timestamp', (t) => {
  const { root, db } = setup(t)
  const file = join(root, 'collections/storefront-api/products/get-all-products.request.yaml')
  const stamp = new Date('2025-01-01')
  fs.utimesSync(file, stamp, stamp)
  const draft = db.load()
  products(draft).item[0].request!.method = 'DELETE'
  assert.equal(products(db.load()).item[0].request!.method, 'GET')
  const original = fs.readFileSync(file, 'utf8')
  fs.writeFileSync(file, original.replace('Get all products', 'Get new products'))
  fs.utimesSync(file, stamp, stamp)
  assert.throws(() => db.save(draft), /changed on disk/)
  assert.equal(products(db.load()).item[0].name, 'Get new products')
  fs.writeFileSync(file, 'broken: [')
  assert.throws(() => db.load(), /Invalid YAML/)
})

test('collection reordering persists in one file and legacy workspaces upgrade on reorder', (t) => {
  const { root, db } = setup(t)
  const orderFile = join('collections', '_order.yaml')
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
  const child = before.collections.find((c) => c.id === 'payments')!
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
  assert.ok(fs.existsSync(join(path, '_folder.yaml')))
  assert.ok(fs.existsSync(join(path, 'list-payments.request.yaml')))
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
  moved.collections.push(products(moved).item.pop()!)
  db.save(moved)
  assert.ok(!fs.existsSync(path))
  assert.ok(fs.existsSync(join(root, 'collections/payments-api/_collection.yaml')))
  assert.deepEqual(exportFile(db.load().collections.at(-1)!).data, standalone)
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
    fs.existsSync(join(root, 'collections/storefront-api/renamed/delete-product-2.request.yaml')),
  )
  const next = db.load()
  store(next).item.shift()
  db.save(next)
  assert.equal(fs.existsSync(join(root, 'collections/storefront-api/renamed')), false)
})

test('storage validates metadata, directories, and all destinations before replacing files', (t) => {
  const root = tempDirectory(t),
    db = storage(root, { seedSamples: false })
  const collection = join(root, 'collections', 'test')
  fs.mkdirSync(collection)
  assert.deepEqual(db.load().collections, [])
  const file = join(collection, '_collection.yaml')
  fs.writeFileSync(file, 'order: {}')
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
  const save = (...collections: Entry[]) => db.save({ ...data, collections })
  assert.equal(slug('!'), 'untitled')
  assert.throws(() => save(c, c), /duplicate ID/)
  assert.throws(() => save({ ...c, item: [{ id: 'bad', name: 'Test' }] }), /Missing request/)
  fs.writeFileSync(collection, 'occupied')
  assert.throws(() => save(c), /Invalid directory/)
  fs.unlinkSync(collection)
  const env = join(root, 'environments', 'test.environment.yaml')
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
