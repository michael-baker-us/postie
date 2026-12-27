import { createServer } from 'node:http'
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { storage } from '../server/storage.ts'

const run = promisify(execFile)
const rounds = Number(process.argv[2] ?? 5)
if (!Number.isInteger(rounds) || rounds < 1) throw Error('Choose a positive number of rounds.')
const dir = mkdtempSync(join(tmpdir(), 'postie-benchmark-'))
let hits = 0
const server = createServer((_req, res) => {
  hits++
  res.setHeader('Content-Type', 'application/json')
  res.end('{"ok":true}')
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
try {
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('No port')
  const url = 'http://127.0.0.1:' + address.port
  const postie = fileURLToPath(new URL('../build/postie.js', import.meta.url))
  const newman = fileURLToPath(import.meta.resolve('newman/bin/newman.js'))
  const db = storage(dir, { seedSamples: false })
  const median = (values: number[]) => {
    values.sort((a, b) => a - b)
    return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2
  }
  for (const count of [1, 100, 500]) {
    const item = Array.from({ length: count }, (_, i) => ({
      id: 'r' + i,
      name: 'Request ' + i,
      request: { method: 'GET', header: [], url },
    }))
    const event = [
      { listen: 'test', script: { exec: ['pm.test("OK", () => pm.response.to.have.status(200))'] } },
    ]
    const info = {
      name: 'Benchmark',
      _postman_id: 'bench',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    }
    db.save({ ...db.load(), collections: [{ id: 'bench', name: 'Benchmark', item, event }] })
    writeFileSync(join(dir, 'bench.json'), JSON.stringify({ info, item, event }))
    const commands = [
      [postie, 'run', 'bench', '-w', dir, '--silent'],
      [postie, 'run', './bench.json', '--silent'],
      [newman, 'run', 'bench.json', '--silent'],
    ]
    const samples = commands.map(() => [] as number[])
    for (let r = 0; r <= rounds; r++) {
      for (let j = 0; j < commands.length; j++) {
        const i = (j + r) % commands.length
        hits = 0
        const start = performance.now()
        // Check assertions in the untimed warm-up. Rotate launch order and
        // measure full process time with identical quiet output thereafter.
        const command = commands[i]
        const args = r
          ? command
          : [
              ...command.slice(0, -1),
              ...(i === 2 ? ['-r', 'json', '--reporter-json-export', 'warmup.json'] : ['--json']),
            ]
        const { stdout } = await run(process.execPath, args, {
          cwd: dir,
          timeout: 120000,
          maxBuffer: 8 * 1024 * 1024,
        })
        if (!r) {
          const assertions =
            i === 2
              ? JSON.parse(readFileSync(join(dir, 'warmup.json'), 'utf8')).run.stats.assertions.total
              : JSON.parse(stdout).summary.total.passed
          if (assertions !== count) throw Error('Unexpected assertion count ' + assertions)
        }
        const ms = performance.now() - start
        if (hits !== count) throw Error('Unexpected request count ' + hits)
        if (r) samples[i].push(ms)
      }
    }
    const [yaml, json, newmanMs] = samples.map(median)
    console.log(
      JSON.stringify({
        requests: count,
        rounds,
        postieYaml: Math.round(yaml),
        postieJson: Math.round(json),
        newmanJson: Math.round(newmanMs),
        unit: 'ms',
      }),
    )
  }
} finally {
  server.close()
  rmSync(dir, { recursive: true, force: true })
}
