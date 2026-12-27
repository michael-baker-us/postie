import { origin } from '../server/config.ts'
import type { requestWorker } from '../server/requestWorker.ts'
import type { RunDone, WorkerMessage } from '../shared/contracts.ts'
import type { Options } from './options.ts'
import type { Execution, Result, Row } from '../src/model.ts'
import { summarize } from '../src/runner/metrics.ts'

export async function execute(
  input: Execution,
  child: ReturnType<typeof requestWorker>,
  options: Options,
  globals: Row[],
  update: (r: Result) => void,
) {
  const results: Result[] = []
  const start = Date.now()
  const begin = performance.now()
  let done: RunDone | undefined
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
  }, options.timeout)
  try {
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', () => reject(Error('The request process stopped unexpectedly.')))
      child.on('message', (data: WorkerMessage) => {
        if (data.result) {
          results.push(data.result)
          update(data.result)
        }
        if (data.error) reject(Error(data.error))
        if (data.done) {
          done = data.done
          resolve()
        }
      })
      if (!child.connected) return reject(Error('The request process failed to start.'))
      child.send({
        ...input,
        origin,
        cli: {
          globals,
          abortOnError: options.abortOnError,
          scriptTimeout: options.scriptTimeout,
          timeout: options.timeout,
          logs: options.verbose || options.reports.includes('html'),
          exportGlobals: !!options['export-globals'],
        },
      })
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
  return { summary, results, error, interrupted, done: done as RunDone | undefined }
}
