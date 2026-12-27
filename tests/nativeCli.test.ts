import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { serve, tempDirectory } from './fixtures.ts'
import { storage } from '../server/storage.ts'
import { runsAt } from '../server/runnerStore.ts'
import type { Entry } from '../src/model.ts'

const cli = fileURLToPath(new URL('../build/postie.js', import.meta.url))
function setup(t: TestContext) {
  const cwd = tempDirectory(t)
  const root = join(cwd, 'workspace')
  const db = storage(root, { seedSamples: false })
  function run(...args: string[]) {
    return new Promise<{ code: number | string; stdout: string; stderr: string }>((resolve, reject) => {
      execFile(
        process.execPath,
        [cli, ...args],
        {
          cwd,
          env: { ...process.env, POSTIE_HOME: root },
          timeout: 20000,
        },
        (error, stdout, stderr) => {
          if (error && !error.code) reject(error)
          else resolve({ code: error?.code ?? 0, stdout, stderr })
        },
      )
    })
  }
  return { db, root, cwd, run, runner: runsAt(root) }
}
const request = (id: string, url: string): Entry => ({
  id,
  name: id,
  request: { url, method: 'GET', header: [] },
})
const profile = {
  name: 'Nightly Regression',
  collectionId: 'shop',
  folderId: 'folder',
  envId: 'ci',
  delay: 0,
  stop: false,
  fileName: 'rows.csv',
  iterations: 2,
  selected: ['login', 'read'],
  layout: ['login', 'read'],
  details: { request: 'none', response: 'all' },
} as const

test('native CLI follows saved layout and inherited scripts, reuses data and captures, and shares history with the UI', async (t) => {
  const { db, cwd, root, run, runner } = setup(t)
  const received: string[] = []
  const { url } = await serve(t, (req, res) => {
    received.push(req.url!)
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ items: [{ id: 'abc' }], token: 'response-secret' }))
  })
  const login = request('login', '{{host}}/login/{{row}}')
  login.captures = [
    { key: 'session', scope: 'environment', source: { kind: 'json', path: ['items', 0, 'id'] } },
  ]
  const read = request('read', '{{host}}/read/{{session}}/{{row}}')
  const folder: Entry = {
    id: 'folder',
    name: 'Shop folder',
    item: [read, login, request('excluded', url + '/excluded')],
    event: [
      { listen: 'test', script: { exec: ['pm.test("OK", () => pm.response.to.have.status(200))'] } },
    ],
  }
  const collection: Entry = {
    id: 'shop',
    name: 'Store',
    item: [folder],
    event: [
      { listen: 'prerequest', script: { exec: ['pm.variables.set("row",pm.iterationData.get("id"))'] } },
    ],
  }
  db.save({
    ...db.load(),
    collections: [collection],
    environments: [{ id: 'ci', name: 'CI', values: [{ key: 'host', value: url }] }],
  })
  const previous = runner({
    action: 'save',
    profile: { ...profile, selected: [...profile.selected], layout: [...profile.layout] },
  })
  const revision = db.load().revision
  const args = ['run', '--config', profile.name]
  assert.match((await run(...args)).stderr, /Reattach/)
  assert.deepEqual(received, [])
  writeFileSync(join(cwd, 'rows.csv'), 'id\n01\n02\n')
  const first = await run(
    ...args,
    '--data',
    'rows.csv',
    '--json',
    '--report',
    'html,junit,json',
    '--record',
  )
  assert.equal(first.code, 0, first.stderr)
  assert.deepEqual(received, ['/login/01', '/read/abc/01', '/login/02', '/read/abc/02'])
  assert.equal(JSON.parse(first.stdout).summary.total.passed, 4)
  const file = (ext: string) => readFileSync(join(cwd, 'postie-reports', 'postie.' + ext), 'utf8')
  assert.deepEqual(JSON.parse(file('json')), JSON.parse(first.stdout))
  assert.doesNotMatch(first.stdout, /response-secret/)
  assert.match(file('xml'), /<testsuite .*tests="4" failures="0"/)
  assert.match(file('html'), /Request details not retained/)
  assert.match(file('html'), /\[redacted\]/)
  assert.doesNotMatch(file('html'), /response-secret/)
  assert.equal(db.load().revision, revision)
  const history = runner({ action: 'history', previous })
  assert.equal(history.length, 1)
  assert.equal(history[0].total.passed, 4)
  assert.ok(history[0].tree)
  assert.doesNotMatch(
    readFileSync(join(root, '.local', previous.id + '.history.yaml'), 'utf8'),
    /response-secret|\/login\//,
  )
  read.name = 'Changed request'
  db.save({ ...db.load(), collections: [collection] })
  const next = await run('run', '--config', previous.id, '-d', 'rows.csv', '--compare', '--json')
  assert.equal(next.code, 0, next.stderr)
  const comparison = JSON.parse(next.stdout).comparison
  assert.equal(comparison.start, history[0].start)
  assert.equal(comparison.collectionChanged, true)
  assert.deepEqual(comparison.changes[0].fields, ['Renamed'])
  assert.equal(runner({ action: 'history', previous }).length, 1)
})

test('native send and folder runs resolve names or IDs and return CI failures and reports', async (t) => {
  const { db, run, cwd } = setup(t)
  const received: string[] = []
  const { url } = await serve(t, (req, res) => {
    received.push(req.url!)
    res.writeHead(req.url === '/bad' ? 404 : 200)
    setTimeout(() => res.end('hello'), 20)
  })
  const bad = request('bad', '{{host}}/bad')
  bad.event = [
    {
      listen: 'test',
      script: { exec: ['pm.test("bad <value> & result", () => pm.expect(1).to.eql(2))'] },
    },
  ]
  const one = request('one', '{{host}}/one')
  const nested = { id: 'f', name: 'Nested', item: [request('two', '{{host}}/{{id}}')] }
  db.save({
    ...db.load(),
    collections: [{ id: 's', name: 'Shop', item: [one, bad, nested] }],
    environments: [{ id: 'local', name: 'Test', values: [{ key: 'host', value: url }] }],
  })
  const sent = await run('send', 'one', '-e', 'local', '--collection', 'Shop')
  assert.equal(sent.code, 0, sent.stderr)
  assert.match(sent.stdout, /hello/)
  assert.ok(!existsSync(join(cwd, 'postie-reports')))
  const failed = await run(
    'send',
    'bad',
    '--environment',
    'Test',
    '--report',
    'junit',
    '--report-dir',
    'ci',
  )
  assert.equal(failed.code, 1, failed.stderr)
  const xml = readFileSync(join(cwd, 'ci/postie.xml'), 'utf8')
  assert.match(xml, /failures="1"/)
  assert.match(xml, /bad &lt;value&gt; &amp; result/)
  writeFileSync(join(cwd, 'rows.json'), '[{"id":"A"},{"id":"B"}]')
  const slow = await run(
    'run',
    's',
    '--folder',
    'Nested',
    '-e',
    'Test',
    '--data',
    'rows.json',
    '--max-p95',
    '1',
    '--max-average',
    '1',
    '--json',
  )
  assert.equal(slow.code, 1, slow.stderr)
  assert.equal(JSON.parse(slow.stdout).issues.length, 2)
  assert.equal(JSON.parse(slow.stdout).summary.state, 'Failed')
  assert.deepEqual(received, ['/one', '/bad', '/A', '/B'])
})

test('native list and validate work offline and reject ambiguous or stale inputs before execution', async (t) => {
  const { root, run, db, runner } = setup(t)
  const api = {
    id: 'shop',
    name: 'Shop',
    item: [request('one', '{{host}}/one'), { ...request('two', '{{host}}/two'), name: 'one' }],
  }
  db.save({ ...db.load(), collections: [api] })
  assert.equal((await run('validate', '--workspace', root)).code, 0)
  const rows = JSON.parse((await run('list', '--json')).stdout)
  assert.deepEqual(
    rows.map((r: { id: string }) => r.id),
    ['shop', 'one', 'two'],
  )
  assert.match((await run('--help')).stdout, /postie run --config/)
  assert.match((await run('--version')).stdout, /^\d+\./)
  for (const args of [
    ['run', 'Shop', '--config', 'x'],
    ['run', 'Shop', '--record'],
    ['run', 'Shop', '--report', 'pdf'],
    ['run', 'shop', '-n', '0'],
    ['send', 'one', '--folder', 'other'],
    ['run', 'shop', '-e', 'missing'],
    ['run', 'shop', '--unknown'],
    ['validate', '--record'],
  ]) {
    const result = await run(...args)
    assert.equal(result.code, 2, result.stderr)
  }
  const next = db.load()
  next.collections[0].item![0].name = 'duplicate'
  next.collections[0].item![1].name = 'duplicate'
  db.save(next)
  assert.match((await run('send', 'duplicate')).stderr, /Use an ID/)
  runner({
    action: 'save',
    profile: { ...profile, folderId: '', envId: '', selected: ['deleted'], layout: ['deleted'] },
  })
  assert.match((await run('validate')).stderr, /Missing or duplicate request/)
  assert.equal((await run('run', '--config', profile.name)).code, 2)
  assert.ok(!existsSync(join(root, '.local')))
})

test(
  'interrupting a CLI run closes the active request and reports a stopped run',
  {
    skip: process.platform === 'win32',
  },
  async (t) => {
    const { root, db } = setup(t)
    const { server, url } = await serve(t)
    db.save({
      ...db.load(),
      collections: [{ id: 'slow', name: 'Slow', item: [request('pending', url)] }],
    })
    const child = spawn(process.execPath, [cli, 'run', 'slow', '-w', root, '--json'])
    t.after(() => {
      child.kill()
    })
    const signal = AbortSignal.timeout(10000)
    const exit = once(child, 'close', { signal })
    let output = ''
    child.stdout.on('data', (chunk) => (output += chunk))
    const [incoming] = await once(server, 'request', { signal })
    const closed = once(incoming.socket, 'close', { signal })
    child.kill('SIGINT')
    const [[code]] = await Promise.all([exit, closed])
    assert.equal(code, 130)
    assert.equal(JSON.parse(output).summary.state, 'Stopped')
  },
)
