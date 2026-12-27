import type { Entry, Workspace } from '../../src/model.ts'
import type { WorkerMessage } from '../../shared/contracts.ts'
import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

type Batch = Entry & { item: Array<Entry & { request: NonNullable<Entry['request']> }> }
type Collection = Omit<Entry, 'item'> & { item: Batch[] }
type Responses = {
  load: Workspace & { collections: Collection[] }
  save: { revision: string; error: string }
  import: Collection[]
  export: { data: Entry }
  run: WorkerMessage[]
}
export type Host = Awaited<ReturnType<typeof start>>
export type BenchmarkWorkspace = Responses['load']

// Bind only to loopback and wait for our own server to announce itself. Never
// fall back to an existing Postie instance, including when the port is taken.
export async function start(root: string) {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = (probe.address() as import('node:net').AddressInfo).port
  await new Promise((resolve) => probe.close(resolve))
  const child = fork(new URL('../../server/index.ts', import.meta.url), [], {
    env: { ...process.env, POSTIE_HOME: root, PORT: String(port) },
    silent: true,
  })
  const origin = 'http://127.0.0.1:' + port
  let error = ''
  child.stderr!.on('data', (data) => {
    error = (error + data).slice(-2000)
  })
  const exit = once(child, 'exit')
  async function stop() {
    if (child.exitCode === null && !child.signalCode) child.kill()
    await exit
  }
  try {
    let ready = false
    child.stdout!.on('data', (data) => {
      if (String(data).includes('Postie running at ' + origin)) ready = true
    })
    for (let i = 0; !ready; i++) {
      if (i >= 300 || child.exitCode !== null) throw Error('Server startup failed: ' + error)
      await sleep(50)
    }
    const post = async <T extends keyof Responses>(
      route: T,
      data: object = {},
      status: number | number[] = 200,
    ): Promise<Responses[T]> => {
      assert.equal(child.exitCode, null, error)
      const response = await fetch(origin + '/api/' + route, {
        method: 'POST',
        headers: {
          origin,
          'x-postie': 'local',
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/json',
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(route === 'run' ? 1800000 : 120000),
      })
      const text = await response.text()
      assert.ok(
        [status].flat().includes(response.status),
        route + ' ' + response.status + ' ' + text.slice(0, 200),
      )
      return route === 'run'
        ? (text
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line)) as Responses[T])
        : JSON.parse(text)
    }
    return { origin, post, stop }
  } catch (e) {
    await stop()
    throw e
  }
}

export function fixture(count: number) {
  const item: Batch[] = []
  for (let i = 0; i < count; i++) {
    if (i % 100 === 0) item.push({ id: 'batch-' + i, name: 'Batch ' + i, item: [] })
    const post = i % 5 === 0
    item.at(-1)!.item.push({
      id: 'case-' + i,
      name: 'Lookup ' + String(i).padStart(6, '0'),
      request: {
        method: post ? 'POST' : 'GET',
        url: '{{postieOrigin}}/demo/products?limit=1&case=' + i,
        header: [
          { key: 'Accept', value: 'application/json' },
          { key: 'X-Case', value: String(i) },
        ],
        ...(post && {
          body: {
            mode: 'raw',
            raw: JSON.stringify({ id: i, description: 'sample '.repeat(40) }),
            options: { raw: { language: 'json' } },
          },
        }),
      },
    })
  }
  return { info: { name: 'Benchmark', _postman_id: 'fixture' }, item }
}

export const countRequests = (node: Entry): number =>
  node.item ? node.item.reduce((n, v) => n + countRequests(v), 0) : 1

export async function runBatch(post: Host['post'], requests: Entry[]) {
  const collection = {
    name: 'Loopback',
    item: requests,
    event: [
      {
        listen: 'test',
        script: {
          type: 'text/javascript',
          exec: [
            'pm.test("Successful response", () => pm.expect(pm.response.code).to.be.oneOf([200, 201]))',
          ],
        },
      },
    ],
  }
  const lines = await post('run', { collection, runDetails: { request: 'none', response: 'none' } })
  const last = lines.pop()
  assert.ok(last?.done, last?.error || 'Missing completion')
  assert.equal(lines.length, requests.length)
  return lines.map(({ result }, i) => {
    assert.ok(result)
    assert.equal(result.id, requests[i].id)
    assert.ok(!result.error, result.error)
    assert.ok([200, 201].includes(result.code!), 'Unexpected status ' + result.code)
    assert.equal(result.tests.length, 1)
    assert.ok(result.tests[0].passed, result.tests[0].error)
    assert.ok(Number.isFinite(result.ms))
    return result.ms
  })
}
