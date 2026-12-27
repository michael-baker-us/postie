import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { storage } from '../server/storage.ts'
import { importFile } from '../server/collectionFormat.ts'
import { tempDirectory, serve } from './fixtures.ts'

const cli = fileURLToPath(new URL('../server/cli.ts', import.meta.url))
const newman = fileURLToPath(import.meta.resolve('newman/bin/newman.js'))

function setup(t: TestContext, port: number) {
  const cwd = tempDirectory(t)
  const root = join(cwd, 'workspace')
  const env = { ...process.env, POSTIE_HOME: root, PORT: String(port), TMPDIR: cwd }
  const run = (...args: string[]) =>
    promisify(execFile)(process.execPath, ['--experimental-strip-types', ...args], { cwd, env })
  return { root, db: storage(root), run, cwd }
}

test('Newman executes the saved tree and standalone exports, preserving scripts and request data', async (t) => {
  const received: { url?: string; headers: import('node:http').IncomingHttpHeaders; body: string }[] = []
  const { port } = await serve(t, async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    received.push({ url: req.url, headers: req.headers, body })
    res.end('ok')
  })
  const { db, run, cwd } = setup(t, port)
  const collection = importFile({
    info: { name: 'Test API', _postman_id: 'test', schema: 'v2.0' },
    auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}' }] },
    event: [{ listen: 'prerequest', script: { exec: ['pm.environment.set("marker", "from-script")'] } }],
    item: [
      {
        name: 'Items',
        event: [
          {
            listen: 'test',
            script: {
              exec: [
                'pm.test("expected status", () => pm.response.to.have.status(Number(pm.variables.get("expected"))))',
              ],
            },
          },
        ],
        item: [
          {
            name: 'Publish',
            request: {
              method: 'POST',
              url: { raw: '{{baseUrl}}/:id?q={{marker}}', variable: [{ key: 'id', value: '42' }] },
              body: {
                mode: 'raw',
                raw: '{{row}},{{$uuid}},{{$timestamp}}',
                options: { raw: { language: 'csv' } },
              },
            },
          },
        ],
      },
    ],
  })
  const environment = importFile({
    id: 'ci',
    name: 'CI Local',
    values: [
      { key: 'baseUrl', value: '{{postieOrigin}}/api' },
      { key: 'token', value: 'only-in-environment' },
      { key: 'token', value: 'disabled', enabled: false },
      { key: 'expected', value: '200' },
    ],
  })
  const before = db.save({ ...db.load(), collections: [collection], environments: [environment] })
  fs.writeFileSync(join(cwd, 'rows.csv'), 'row\nfirst\nsecond\n')
  const flags = ['--folder', 'Items', '-d', 'rows.csv', '--color', 'off']
  await run(cli, 'run', 'Test API', '-e', 'CI Local', ...flags)
  await run(cli, 'export', 'test', '--environment=ci')
  const file = 'newman/test-api.postie_collection.json'
  const text = fs.readFileSync(join(cwd, file), 'utf8')
  assert.match(JSON.parse(text).info.schema, /v2\.1\.0/)
  assert.doesNotMatch(text, /only-in-environment/)
  await run(newman, 'run', file, '-e', 'newman/ci-local.postie_environment.json', ...flags)
  assert.equal(received.length, 4)
  for (const [i, req] of received.entries()) {
    assert.equal(req.url, '/api/42?q=from-script')
    assert.equal(req.headers.authorization, 'Bearer only-in-environment')
    assert.equal(req.headers['content-type'], 'text/csv')
    assert.equal(req.body.split(',')[0], i % 2 ? 'second' : 'first')
    assert.match(req.body, /,[\da-f-]{36},\d{10}$/i)
  }
  assert.equal(new Set(received.map((r) => r.body.split(',')[1])).size, 4)
  await assert.rejects(
    run(
      cli,
      'run',
      'test',
      '-e',
      './newman/ci-local.postie_environment.json',
      '--env-var',
      'expected=201',
    ),
    (error) => {
      assert.ok(
        error instanceof Error &&
          'code' in error &&
          'stdout' in error &&
          typeof error.stdout === 'string',
      )
      assert.equal(error.code, 1)
      assert.match(error.stdout, /AssertionError/)
      return true
    },
  )
  assert.equal(db.load().revision, before)
  assert.ok(!fs.readdirSync(cwd).some((name) => name.startsWith('postie-newman-')))
})

test('CLI reads a Git checkout without seeding environments and rejects ambiguous names', async (t) => {
  const { root, run, db } = setup(t, 3210)
  const data = db.load()
  data.collections.push({ name: 'Storefront API', id: 'duplicate', item: [] })
  db.save(data)
  fs.rmSync(join(root, 'environments'), { recursive: true })
  const { stdout } = await run(cli, 'run', '--list')
  assert.match(stdout, /store\tStorefront API/)
  await assert.rejects(run(cli, 'run', 'Storefront API'), /Use an ID/)
  await assert.rejects(run(cli, 'run', 'store', '-e', 'Development'), /Unknown environment/)
  assert.ok(!fs.existsSync(join(root, 'environments')))
})

test('CLI help, list, missing arguments and export errors are actionable', async (t) => {
  const { run, cwd } = setup(t, 3210)
  assert.match((await run(cli, 'run', '--help')).stdout, /--list/)
  await assert.rejects(
    run(cli, 'run'),
    (e) =>
      e instanceof Error &&
      'code' in e &&
      'stdout' in e &&
      typeof e.stdout === 'string' &&
      e.code === 1 &&
      e.stdout.includes('--list'),
  )
  assert.match((await run(cli, 'export', '--list')).stdout, /environment\tdevelopment/)
  for (const args of [['-e'], ['--environment', '--list'], ['-e', 'development', '-e', 'development']])
    await assert.rejects(run(cli, 'run', 'store', ...args), /Specify one environment/)
  await assert.rejects(run(cli, 'export', 'store', '--extra'), /npm run export/)
  await run(cli, 'export', 'store')
  assert.equal(fs.readdirSync(join(cwd, 'newman')).length, 1)
  fs.renameSync(join(cwd, 'newman'), join(cwd, 'old'))
  fs.symlinkSync(join(cwd, 'old'), join(cwd, 'newman'), 'dir')
  await assert.rejects(run(cli, 'export', 'store'), /Invalid export directory/)
})

test('CLI default help needs no workspace or server', async () => {
  const { PORT, POSTIE_HOME, ...env } = process.env
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['--experimental-strip-types', cli, 'run', '-h'],
    { env },
  )
  assert.match(stdout, /--list/)
})

for (const signal of ['SIGINT', 'SIGTERM'])
  test(
    'CLI forwards ' + signal + ' to Newman and cleans up its run directory',
    { timeout: 15000 },
    async (t) => {
      const { server, port, url } = await serve(t)
      const { cwd, db, root } = setup(t, port)
      db.save({
        ...db.load(),
        collections: [
          {
            name: 'Slow',
            id: 'slow',
            item: [{ name: 'wait', id: 'pending', request: { method: 'GET', url, header: [] } }],
          },
        ],
      })
      const child = spawn(process.execPath, ['--experimental-strip-types', cli, 'run', 'slow'], {
        cwd,
        env: { ...process.env, POSTIE_HOME: root, TMPDIR: cwd },
      })
      t.after(() => child.kill())
      server.once('request', () => child.kill(signal as NodeJS.Signals))
      const code = await new Promise((resolve, reject) =>
        child.once('exit', resolve).once('error', reject),
      )
      assert.equal(code, signal === 'SIGINT' ? 130 : 1)
      assert.ok(!fs.readdirSync(cwd).some((name) => name.startsWith('postie-newman-')))
    },
  )
