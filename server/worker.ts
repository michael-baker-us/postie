import type { WorkerInput } from '../shared/contracts.ts'
import type { Result } from '../src/model.ts'
import { execute } from './run.ts'

process.once('message', async (options: WorkerInput) => {
  let result: Result | undefined, file: Buffer | undefined
  try {
    const done = await execute(options, (item, bytes) => {
      if (!options.download) return process.send!({ result: item })
      result = item
      file = bytes
    })
    // Keep binary data out of JSON IPC. Only the final response goes to the pipe.
    process.send!({ done, result }, () => {
      if (file) process.stdout.end(file, () => process.disconnect())
      else process.disconnect()
    })
  } catch (error) {
    process.send!({ error: (error as Error).message }, () => process.disconnect())
  }
})
