import type { Entry } from '../src/model.ts'
import type { Profile } from '../src/runner/profiles.ts'
import type { Summary } from '../src/runner/metrics.ts'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { workspaces } from '../server/workspaces.ts'
import { tempDirectory } from './fixtures.ts'
import { encode } from '../server/yaml.ts'

const profile: Omit<Profile, 'id'> = {
  name: 'Smoke tests',
  collectionId: 'store',
  folderId: '',
  envId: 'development',
  iterations: 3,
  delay: 25,
  stop: true,
  fileName: 'cases.csv',
  layout: [{ folder: 'products', items: ['list-products'] }],
  selected: ['list-products'],
  details: { request: 'none', response: ['list-products'] },
}
const stats = { count: 2, failures: 0, tests: 1, passed: 1, average: 24, p95: 32, failureRate: 0 }
const summary: Summary = {
  start: 1,
  duration: 100,
  state: 'Complete',
  iterations: 1,
  total: stats,
  requests: { 'list-products': stats },
}

test('incomplete runner commands cannot save a profile or a history entry', (t) => {
  const { runner } = workspaces(tempDirectory(t)).open()
  assert.throws(() => runner({ action: 'save' }), /Invalid run configuration/)
  assert.throws(() => runner({ action: 'record', summary }), /configuration changed/)
  const previous = runner({ action: 'save', profile })
  assert.throws(() => runner({ action: 'record', previous }), /Invalid run summary/)
  assert.deepEqual(runner({ action: 'history', previous }), [])
})

test('configurations and history are isolated from collection edits, other workspaces and stale writes', (t) => {
  const root = tempDirectory(t)
  const spaces = workspaces(root)
  const { runner, load } = spaces.open()
  const revision = load().revision
  const previous = runner({ action: 'save', profile: { ...profile, data: [{ token: 'secret' }] } })
  assert.deepEqual(previous, { ...profile, id: previous.id })
  assert.equal(load().revision, revision)
  assert.deepEqual(spaces.open(spaces.create('Empty')).runner({ action: 'list' }), [])
  assert.deepEqual(workspaces(root).open().runner({ action: 'list' }), [previous])
  assert.deepEqual(runner({ action: 'history', previous }), [])
  assert.deepEqual(runner({ action: 'search' }), [
    { profile: previous, file: 'runs/smoke-tests.run.yaml', runs: [] },
  ])
  assert.equal(fs.existsSync(join(root, '.local')), false)
  assert.throws(() => runner({ action: 'save', profile }), /different configuration name/)
  assert.throws(() => runner({ action: 'unknown', previous }), /Unknown runner/)
  assert.throws(() => runner({ action: 'save', profile: { ...profile, iterations: 0 } }), /Invalid run/)
  assert.throws(
    // @ts-expect-error Invalid totals must be rejected before a run is saved.
    () => runner({ action: 'record', previous, summary: { ...summary, total: {} } }),
    /Invalid runner metrics/,
  )
  assert.throws(
    () => runner({ action: 'record', previous, summary: { ...summary, state: 'sensitive' } }),
    /Invalid run summary/,
  )
  runner({
    action: 'record',
    previous,
    summary: { ...summary, body: 'secret', total: { ...stats, headers: ['secret'] } },
  })
  const file = join(root, '.local', previous.id + '.history.yaml')
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /secret/)
  assert.deepEqual(runner({ action: 'history', previous }), [summary])
  const { requests, ...aggregate } = summary
  assert.deepEqual(runner({ action: 'search' }), [
    { profile: previous, file: 'runs/smoke-tests.run.yaml', runs: [aggregate] },
  ])
  const changed = runner({ action: 'save', previous, profile: { ...profile, name: 'Latency check' } })
  assert.equal(changed.id, previous.id)
  assert.deepEqual(fs.readdirSync(join(root, 'runs')), ['latency-check.run.yaml'])
  assert.throws(() => runner({ action: 'delete', previous }), /changed on disk/)
  assert.throws(() => runner({ action: 'record', previous, summary }), /changed on disk/)
  assert.throws(() => runner({ action: 'save', previous, profile }), /changed on disk/)
  fs.writeFileSync(file, encode(Array(100).fill(summary)))
  const request = { previous: changed }
  runner({ ...request, action: 'record', summary: { ...summary, start: 2 } })
  const history = runner({ ...request, action: 'history' })
  assert.equal(history.length, 100)
  assert.equal(history[0].start, 2)
  runner({ ...request, action: 'clear' })
  assert.deepEqual(runner({ ...request, action: 'history' }), [])
  runner({ ...request, action: 'delete' })
  assert.deepEqual(runner({ action: 'list' }), [])
  assert.throws(() => runner({ ...request, action: 'record', summary }), /changed on disk/)
})

test('runner storage rejects symlink destinations and duplicate IDs', (t) => {
  const root = tempDirectory(t)
  const { runner } = workspaces(root).open()
  const dir = join(root, 'runs')
  fs.symlinkSync(root, dir, 'dir')
  assert.throws(() => runner({ action: 'list' }), /Invalid runner directory/)
  fs.unlinkSync(dir)
  const previous = runner({ action: 'save', profile })
  const file = join(dir, 'other.run.yaml')
  fs.writeFileSync(join(dir, 'unrelated.json'), 'ignored')
  fs.symlinkSync(join(dir, 'smoke-tests.run.yaml'), file)
  assert.throws(() => runner({ action: 'list' }), /Invalid runner file/)
  fs.unlinkSync(file)
  fs.writeFileSync(file, encode(previous))
  assert.throws(() => runner({ action: 'list' }), /duplicate run ID/)
  fs.unlinkSync(file)
  fs.symlinkSync(root, join(root, '.local'), 'dir')
  assert.throws(() => runner({ action: 'record', previous, summary }), /Invalid runner directory/)
})

test('history fingerprints the collection, deduplicates reversions and omits private field contents', (t) => {
  const root = tempDirectory(t)
  const { runner } = workspaces(root).open()
  const previous = runner({ action: 'save', profile })
  const record = (source?: object) =>
    runner({ action: 'record', previous, summary, source: source as Entry })
  const source = {
    id: 'store',
    name: 'Store',
    variable: [{ value: 'secret' }],
    auth: { password: 'secret' },
    event: ['prerequest', 'test', 'extra'].map((listen) => ({ listen, script: { exec: ['secret'] } })),
    item: [
      {
        id: 'products',
        name: 'Products',
        item: [
          {
            id: 'list-products',
            name: 'List',
            request: {
              method: 'GET',
              url: 'https://secret',
              header: [{ key: 'token', value: 'secret' }],
              body: { mode: 'raw', raw: 'secret' },
              auth: { token: 'secret' },
            },
          },
          {
            id: 'second',
            name: 'https://secret',
            request: { method: 'secret', foo: 'secret' },
            metadata: 'secret',
          },
          { id: 'third', name: 'Third', request: { method: 'POST', foo: 'secret' } },
        ],
      },
    ],
  }
  assert.throws(() => record({ ...source, id: 'wrong' }), /does not match/)
  record()
  record(source)
  const request = source.item[0].item[0].request
  assert.ok(request.body)
  request.body.raw = 'secret2'
  record(source)
  request.body = { raw: 'secret', mode: 'raw' }
  record(source)
  record(source)
  const file = join(root, '.local', previous.id + '.history.yaml')
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /secret/)
  const [latest, same, changed, original, legacy] = workspaces(root)
    .open()
    .runner({ action: 'history', previous })
  assert.equal(latest.version, original.version)
  assert.equal(latest.version, same.version)
  assert.equal(same.tree, undefined)
  assert.equal(original.tree, undefined)
  assert.equal(legacy.version, undefined)
  assert.notEqual(latest.version, changed.version)
  assert.ok(latest.tree && changed.tree)
  assert.notEqual(latest.tree[2].fields.Body, changed.tree[2].fields.Body)
  assert.equal(latest.tree[2].fields.Headers, changed.tree[2].fields.Headers)
  assert.equal(latest.tree[3].name, 'Hidden name')
  assert.deepEqual(
    latest.tree.map((n) => n.kind),
    ['Collection', 'Folder', 'Request', 'Request', 'Request'],
  )
  assert.ok(latest.tree[0].fields['Pre-request script'])
  assert.ok(latest.tree[0].fields['Post-response script'])
  runner({ action: 'clear', previous })
  assert.ok(!fs.existsSync(file))
})

test('run comparisons recover only matching local commits, following moved and renamed requests', async (t) => {
  const repo = tempDirectory(t)
  const root = join(repo, 'workspace')
  fs.mkdirSync(root)
  const { runner } = workspaces(root).open()
  const previous = runner({ action: 'save', profile })
  const item: Entry = {
    id: 'list-products',
    name: 'List',
    request: { method: 'GET', url: '{{api}}/one', header: [] },
  }
  const record = () =>
    runner({ action: 'record', previous, summary, source: { id: 'store', name: 'Store', item: [item] } })
      .version!
  const read = (...versions: string[]) =>
    runner({ action: 'sources', previous, itemId: item.id, versions })
  const v1 = record()
  assert.deepEqual(await read(v1), {})
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Postie',
        '-c',
        'user.email=test@example.org',
        '-c',
        'commit.gpgsign=false',
        '-c',
        'core.hooksPath=/dev/null',
        ...args,
      ],
      { cwd: repo, encoding: 'utf8' },
    ).trim()
  git('init', '-q')
  const dir = join(root, 'collections', 'store')
  fs.mkdirSync(dir, { recursive: true })
  function commit(name: string) {
    fs.writeFileSync(join(dir, name + '.request.yaml'), encode({ order: 1, ...item }))
    git('add', 'workspace/collections/store')
    git('commit', '-qm', name)
    return { entry: structuredClone(item), commit: git('rev-parse', 'HEAD').slice(0, 8) }
  }
  const original = commit('list')
  fs.unlinkSync(join(dir, 'list.request.yaml'))
  item.name = 'Browse'
  item.request!.url = '{{api}}/two'
  item.event = [{ listen: 'test', script: { exec: ['// updated', '// script'] } }]
  const updated = commit('browse')
  const v2 = record()
  item.request!.url = '{{api}}/draft'
  const draft = record()
  fs.writeFileSync(join(dir, 'browse.request.yaml'), encode(item))
  assert.deepEqual(await read(v1, v2), { [v1]: original, [v2]: updated })
  assert.deepEqual(await read(draft, v2), { [v2]: updated })
  assert.deepEqual(await read('HEAD', 'missing'), {})
  assert.doesNotMatch(
    fs.readFileSync(join(root, '.local', previous.id + '.history.yaml'), 'utf8'),
    /\{\{api\}\}|updated|draft/,
  )
  runner({ action: 'clear', previous })
  assert.deepEqual(await read(v1, v2), {})
})
