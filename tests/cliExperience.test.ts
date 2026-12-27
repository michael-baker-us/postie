import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { setup } from './cliFixture.ts'
import { serve } from './fixtures.ts'

test('native v2 files support variable precedence, multiple folders, delayed scripts, cookies and final exports', async (t) => {
  const { run, cwd } = setup(t)
  const root = join(cwd, 'missing-workspace')
  const events: { path: string; cookie?: string; at: number }[] = []
  const { url } = await serve(t, (req, res) => {
    events.push({ path: req.url!, cookie: req.headers.cookie, at: Date.now() })
    res.setHeader('Set-Cookie', 'sid=private; Path=/')
    res.end('ok')
  })
  const save = (file: string, data: unknown) => writeFileSync(join(cwd, file), JSON.stringify(data))
  const json = (file: string) => JSON.parse(readFileSync(join(cwd, file), 'utf8'))
  save('api.json', {
    info: { name: 'CLI suite' },
    item: [
      {
        name: 'Start',
        item: [
          {
            name: 'Set',
            request: '{{base}}/{{stage}}/{{region}}/{{row}}',
            event: [
              {
                listen: 'test',
                script: {
                  exec: [
                    'setTimeout(()=>pm.environment.set("marker","ready"), 35)',
                    'pm.collectionVariables.set("count", "1")',
                    'pm.globals.set("after","ok")',
                    'pm.test("works",()=>pm.response.to.have.status(200))',
                    'console.log("trace")',
                  ],
                },
              },
            ],
          },
        ],
      },
      { name: 'Excluded', item: [{ name: 'Skip', request: url + '/skip' }] },
      { name: 'Finish', item: [{ name: 'Read', request: '{{base}}/{{marker}}/{{after}}/{{count}}' }] },
    ],
  })
  save('env.json', {
    name: 'Sandbox',
    values: [
      { key: 'base', value: url },
      { key: 'stage', value: 'unused' },
    ],
  })
  save('global.json', { values: [{ key: 'region', value: 'unused' }] })
  save('rows.json', [{ row: '1' }])
  const args = [
    'run',
    'api.json',
    '-w',
    root,
    '-e',
    'env.json',
    '--env-var',
    'stage=test',
    '--env-var',
    'stage=a=b',
    '-g',
    'global.json',
    '--global-var',
    'region=eu',
    '--folder',
    'Start',
    '--folder',
    'Finish',
    '--iteration-count',
    '1',
    '--iteration-data',
    'rows.json',
    '--delay-request',
    '35',
  ]
  const plan = await run(...args, '--dry-run', '--json')
  assert.equal(plan.code, 0, plan.stdout)
  assert.deepEqual(
    JSON.parse(plan.stdout).requests.map((r: { name: string }) => r.name),
    ['Set', 'Read'],
  )
  assert.equal(events.length, 0)
  const result = await run(
    ...args,
    '--verbose',
    '--color',
    'off',
    '--disable-unicode',
    '--export-collection',
    'out/api.json',
    '--export-environment',
    'out/env.json',
    '--export-globals',
    'out/globals.json',
    '--export-cookie-jar',
    'out/cookies.json',
    '--reporters',
    'cli,json,junit',
    '--reporter-json-export',
    'out/report.json',
    '--reporter-junit-export',
    'out/cases.xml',
  )
  assert.equal(result.code, 0, result.stdout + result.stderr)
  assert.deepEqual(
    events.map((r) => r.path),
    ['/a=b/eu/1', '/ready/ok/1'],
  )
  assert.ok(events[1].at - events[0].at >= 60)
  assert.match(events[1].cookie ?? '', /sid=private/)
  assert.match(
    result.stdout,
    /Start[^]*Set[^]*works[^]*trace[^]*Finish[^]*Read[^]*PASSED[^]*Slowest requests/,
  )
  assert.doesNotMatch(result.stdout, /[^\x00-\x7f]|\x1b|private|unused/)
  assert.equal(json('out/report.json').summary.total.count, 2)
  assert.ok(existsSync(join(cwd, 'out/cases.xml')))
  assert.ok(json('out/api.json').variable.some((r: { key: string }) => r.key === 'count'))
  assert.ok(json('out/globals.json').values.some((r: { key: string }) => r.key === 'after'))
  assert.ok(json('out/env.json').values.some((r: { key: string }) => r.key === 'marker'))
  if (process.platform !== 'win32') assert.equal(statSync(join(cwd, 'out/env.json')).mode & 0o777, 0o600)
  assert.ok(!existsSync(root))
  const quiet = await run(...args, '--cookie-jar', 'out/cookies.json', '--silent')
  assert.deepEqual(quiet, { code: 0, stdout: '', stderr: '' })
  assert.match(events[2].cookie ?? '', /sid=private/)
})

test('run output stays readable and CI errors remain machine-readable', async (t) => {
  const { db, run } = setup(t)
  const hits: string[] = []
  const { url } = await serve(t, (req, res) => {
    hits.push(req.url!)
    if (req.url === '/redirect') res.writeHead(302, { Location: '/next' })
    res.end('ok')
  })
  const item = ['redirect', 'bad', 'next'].map((id) => ({
    id,
    name: id,
    request: { url: url + '/' + id, method: 'GET', header: [] },
    event:
      id === 'bad'
        ? [
            {
              listen: 'test',
              script: { exec: ['pm.test("expected success",()=>pm.expect(false).to.be.true)'] },
            },
          ]
        : [],
  }))
  db.save({ ...db.load(), collections: [{ id: 'api', name: 'Demo', item }] })
  const failed = await run('run', 'api', '--bail', 'failure', '--ignore-redirects', '--color', 'on')
  assert.equal(failed.code, 1, failed.stderr)
  assert.deepEqual(hits, ['/redirect', '/bad'])
  assert.match(failed.stdout, /\x1b\[/)
  assert.match(failed.stdout, /expected success/)
  assert.match(failed.stdout, /2\/3 planned/)
  const summary = await run('run', 'api', '--summary', '-x')
  assert.equal(summary.code, 0)
  assert.match(summary.stdout, /FAILED/)
  assert.doesNotMatch(summary.stdout, /✓ GET/)
  const timeout = await run('run', 'api', '--timeout', '10', '--json')
  assert.equal(timeout.code, 1)
  assert.match(JSON.parse(timeout.stdout).error, /timed out/i)
  const baseline = hits.length
  for (const extra of [
    ['--env-var', 'bad'],
    ['--color', 'red'],
    ['--silent', '--summary'],
    ['--export-environment', 'x', '--export-globals', 'x'],
    ['--dry-run', '--report', 'json'],
    ['--timeout-script', 'bad'],
    ['--reporter-json-export', 'a'],
    ['--iterations', '2', '--iteration-count', '2'],
  ]) {
    const invalid = await run('run', 'api', ...extra)
    assert.equal(invalid.code, 2, extra.join(' '))
  }
  assert.equal(hits.length, baseline)
  assert.match((await run('help', 'run')).stdout, /--dry-run/)
  assert.match((await run('run', '--help')).stdout, /--timeout-request/)
})

test('postie newman forwards native JSON files, saved YAML, restricted uploads and built-in reporter flags', async (t) => {
  const { db, run, cwd } = setup(t)
  const bodies: string[] = []
  const { url } = await serve(t, async (req, res) => {
    let text = ''
    for await (const part of req) text += part
    bodies.push(text)
    res.end('ok')
  })
  const api = {
    name: 'Upload',
    id: 'upload',
    item: [
      {
        name: 'Send file',
        id: 'file',
        request: { method: 'POST', url, header: [], body: { mode: 'file', file: { src: 'input.txt' } } },
      },
    ],
  }
  db.save({ ...db.load(), collections: [api] })
  writeFileSync(join(cwd, 'input.txt'), 'sample payload')
  writeFileSync(join(cwd, 'api.json'), JSON.stringify({ info: { name: api.name }, item: api.item }))
  const blocked = await run('run', 'api.json')
  assert.equal(blocked.code, 2)
  assert.match(blocked.stderr, /postie newman/)
  assert.equal(bodies.length, 0)
  const flags = [
    '--working-dir',
    cwd,
    '--no-insecure-file-read',
    '--reporters',
    'json',
    '--reporter-json-export',
    'report.json',
  ]
  for (const args of [
    ['run', 'api.json'],
    ['saved', 'upload'],
  ]) {
    const result = await run('newman', ...args, ...flags)
    assert.equal(result.code, 0, result.stderr)
    const report = JSON.parse(readFileSync(join(cwd, 'report.json'), 'utf8'))
    assert.equal(report.run.stats.requests.total, 1)
  }
  assert.deepEqual(bodies, ['sample payload', 'sample payload'])
  assert.match((await run('newman', 'run', '--help')).stdout, /--ssl-client-cert-list/)
})
