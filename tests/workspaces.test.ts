import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { workspaces } from '../server/workspaces.ts'
import { storage } from '../server/storage.ts'
import { tempDirectory } from './fixtures.ts'

function setup(t: TestContext) {
  const root = tempDirectory(t)
  return { root, spaces: workspaces(root) }
}

test('workspaces have independent files, revisions and stable IDs across restarts and renames', (t) => {
  const { root, spaces } = setup(t)
  const original = spaces.open().load()
  assert.equal(original.root, root)
  assert.equal(original.workspaceName, 'Local Workspace')
  assert.ok(original.collections.length)
  const first = spaces.create('App API')
  const second = spaces.create('App-API')
  assert.notEqual(first, second)
  const db = spaces.open(first)
  const data = db.load()
  assert.deepEqual(data.collections, [])
  assert.deepEqual(data.environments, [])
  assert.equal(data.root, join(root, 'workspaces', 'app-api'))
  assert.equal(spaces.open(second).load().root, join(root, 'workspaces', 'app-api-2'))
  assert.throws(() => spaces.open(second).save(data), /location changed/)
  data.collections = [{ id: 'store', name: 'Different store', item: [] }]
  data.environments = [{ id: 'development', name: 'Private', values: [] }]
  db.save(data)
  assert.throws(() => spaces.open(first).save(data), /changed on disk/)
  assert.deepEqual(spaces.open().load(), original)
  assert.deepEqual(spaces.open(second).load().collections, [])
  assert.deepEqual(storage(data.root, { readOnly: true }).load().collections, data.collections)
  assert.match(fs.readFileSync(join(data.root, '.gitignore'), 'utf8'), /environments\//)
  spaces.rename(first, 'Shop')
  spaces.rename('default', 'Personal')
  const reopened = workspaces(root)
  assert.equal(reopened.open().load().workspaceName, 'Personal')
  assert.equal(reopened.open(first).load().workspaceName, 'Shop')
  assert.equal(reopened.open(first).load().root, data.root)
  assert.deepEqual(reopened.open(first).load().environments, data.environments)
  fs.rmSync(join(data.root, 'environments'), { recursive: true })
  assert.deepEqual(reopened.open(first).load().environments, [])
})

test('workspace selection accepts known IDs and refuses duplicate names and symlinks', (t) => {
  const { root, spaces } = setup(t)
  assert.throws(() => spaces.create('  '), /workspace name/)
  assert.throws(() => spaces.create(' Local WORKSPACE '), /already exists/)
  const id = spaces.create('../project')
  assert.equal(spaces.open(id).load().root, join(root, 'workspaces', 'project'))
  assert.throws(() => spaces.rename(id, 'Local Workspace'), /already exists/)
  assert.throws(() => spaces.open('../project'), /not found/)
  assert.throws(() => spaces.open(null), /not found/)
  assert.equal(spaces.open('missing', true).load().workspaceId, 'default')
  fs.symlinkSync(root, join(root, 'workspaces', 'link'), 'dir')
  assert.equal(spaces.list().length, 2)
  fs.renameSync(join(root, 'workspaces'), join(root, 'other'))
  fs.symlinkSync(join(root, 'other'), join(root, 'workspaces'), 'dir')
  assert.throws(() => spaces.create('outside'), /Invalid workspaces directory/)
})

test('broken metadata and copied workspace IDs do not block other workspaces or redirect saves', (t) => {
  const { root, spaces } = setup(t)
  const id = spaces.create('Orders')
  const other = spaces.create('Billing')
  const saved = spaces.open(id).load()
  const copy = join(root, 'workspaces', 'copy')
  fs.cpSync(saved.root, copy, { recursive: true })
  assert.throws(() => spaces.open(id).save(saved), /not found/)
  assert.equal(spaces.list().filter((entry) => entry.error).length, 2)
  assert.equal(spaces.open(other).load().workspaceName, 'Billing')
  fs.writeFileSync(join(copy, '_workspace.yaml'), 'id: [')
  assert.equal(spaces.list().filter((entry) => entry.error).length, 1)
  assert.deepEqual(spaces.open(id).load(), saved)
  assert.equal(spaces.open().load().workspaceId, 'default')
})

test('partial workspaces seed only the missing directory and discovery skips unrelated files', (t) => {
  for (const dir of ['collections', 'environments'] as const) {
    const root = tempDirectory(t)
    fs.mkdirSync(join(root, dir))
    const spaces = workspaces(root)
    const data = spaces.open().load()
    assert.equal(data[dir].length, 0)
    assert.throws(() => spaces.create(null), /workspace name/)
    assert.throws(() => spaces.create('x'.repeat(81)), /workspace name/)
    const child = join(root, 'workspaces', 'other')
    fs.mkdirSync(child, { recursive: true })
    assert.equal(spaces.list().length, 1)
    fs.writeFileSync(join(child, '_workspace.yaml'), 'id: 2\nname: false')
    assert.match(spaces.list()[1].error!, /Invalid workspace/)
  }
})
