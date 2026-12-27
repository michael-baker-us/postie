import type { Host, BenchmarkWorkspace } from './workload.ts'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { start, fixture, countRequests, runBatch } from './workload.ts'
import { browserChecks } from './browser.ts'

const browserRun = process.argv.includes('--browser-run')
const full = process.argv.includes('--full')

async function competingSaves(post: Host['post'], workspace: BenchmarkWorkspace) {
  const values = ['writer A', 'writer B']
  const saves = await Promise.all(
    values.map((value) => {
      const copy = structuredClone(workspace)
      copy.collections[0].item[0].item[0].request.header[1].value = value
      return post('save', copy, [200, 400])
    }),
  )
  assert.equal(saves.filter((v) => v.revision).length, 1)
  const winner = saves.findIndex((v) => v.revision)
  assert.match(saves[1 - winner].error, /changed on disk/)
  const read = await post('load')
  assert.equal(read.revision, saves[winner].revision)
  assert.equal(read.collections[0].item[0].item[0].request.header[1].value, values[winner])
}

async function check(count: number) {
  const dir = await mkdtemp(join(tmpdir(), 'postie-benchmark-'))
  const stats: Record<string, unknown> = { count }
  const measure = async <T>(name: string, fn: () => Promise<T>) => {
    const t = performance.now()
    const result = await fn()
    stats[name] = Math.round(performance.now() - t)
    console.error(count, name, stats[name] + ' ms')
    return result
  }
  let host: Host | undefined
  try {
    host = await start(dir)
    const empty = await host.post('load')
    const files = [fixture(count)]
    const [collection] = await measure('import', () => host!.post('import', { files }))
    assert.equal(countRequests(collection), count)
    const saved = await measure('create', () =>
      host!.post('save', { ...empty, collections: [collection] }),
    )
    await host.stop()
    host = await start(dir)
    const { post, origin } = host
    const ws = await measure('coldLoad', () => post('load'))
    assert.equal(ws.revision, saved.revision)
    assert.deepEqual(ws.collections, [collection])
    const revision = ws.revision
    await measure('warmLoad', () => post('load'))
    const exported = await measure('export', () => post('export', { revision, id: 'fixture' }))
    assert.equal(countRequests(exported.data), count)
    ws.collections[0].item[0].item[0].request.header[1].value = 'edited'
    const edit = await measure('saveOne', () => post('save', ws))
    assert.notEqual(edit.revision, revision)
    const conflict = await post('save', ws, 400)
    assert.match(conflict.error, /changed on disk/)
    const times: number[] = []
    await measure('readBurst', () =>
      Promise.all(
        Array.from({ length: 4 }, async () => {
          const then = performance.now()
          const read = await post('load')
          times.push(Math.round(performance.now() - then))
          assert.equal(read.revision, edit.revision)
          assert.equal(read.collections[0].item[0].item[0].request.header[1].value, 'edited')
        }),
      ),
    )
    stats.readLatencies = times
    stats.ui = await browserChecks(origin, count, measure, browserRun)
    const batch = collection.item[0].item
    await measure('parallelRuns', () =>
      Promise.all(Array.from({ length: 3 }, () => runBatch(post, batch))),
    )
    const requests = collection.item.flatMap((folder) => folder.item).slice(0, full ? count : 1000)
    const latencies = await measure('scriptedRun', () => runBatch(post, requests))
    latencies.sort((a, b) => a - b)
    stats.scriptedRequests = requests.length
    stats.p50 = latencies[Math.ceil(latencies.length * 0.5) - 1]
    stats.p95 = latencies[Math.ceil(latencies.length * 0.95) - 1]
    stats.executions = batch.length * 3 + requests.length + (browserRun ? count : 0)
    const after = await post('load')
    assert.equal(after.revision, edit.revision)
    await competingSaves(post, after)
    console.log(JSON.stringify(stats))
  } finally {
    await host?.stop()
    await rm(dir, { recursive: true, force: true })
  }
}

const sizes = process.argv
  .slice(2)
  .filter((arg) => arg !== '--full' && arg !== '--browser-run')
  .map(Number)
for (const n of sizes.length ? sizes : [1000, 5000, 10000]) {
  assert.ok(Number.isInteger(n) && n > 0 && n <= 20000, 'Choose a size from 1 to 20000')
  await check(n)
}
