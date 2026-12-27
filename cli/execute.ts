import { origin } from '../server/config.ts'
import { requestWorker } from '../server/requestWorker.ts'
import type { WorkerMessage } from '../shared/contracts.ts'
import type { Execution, Result } from '../src/model.ts'
import { summarize } from '../src/runner/metrics.ts'

export async function execute(input: Execution) {
  const results: Result[] = []
  const start = Date.now()
  const begin = performance.now()
  const child = requestWorker()
  let error = ''
  let interrupted = 0
  const cancel = (signal: NodeJS.Signals) => {
    interrupted = signal === 'SIGINT' ? 130 : 143
    child.kill()
  }
  process.once('SIGINT', cancel)
  process.once('SIGTERM', cancel)
  const timeout = setTimeout(() => {
    error = 'Run timed out'
    child.kill()
  }, 1800000)
  try {
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', () => reject(Error('The request process stopped unexpectedly.')))
      child.on('message', (data: WorkerMessage) => {
        if (data.result) results.push(data.result)
        if (data.error) reject(Error(data.error))
        if (data.done) resolve()
      })
      child.send({ ...input, origin })
    })
  } catch (e) {
    error = interrupted ? 'Run interrupted' : error || (e as Error).message
  } finally {
    clearTimeout(timeout)
    process.removeListener('SIGINT', cancel)
    process.removeListener('SIGTERM', cancel)
    child.kill()
  }
  const summary = summarize(
    results,
    start,
    performance.now() - begin,
    interrupted ? 'Stopped' : error ? 'Error' : 'Complete',
  )
  return { summary, results, error, interrupted }
}
