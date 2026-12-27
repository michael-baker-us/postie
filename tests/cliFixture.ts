import type { TestContext } from 'node:test'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { tempDirectory } from './fixtures.ts'
import { storage } from '../server/storage.ts'
import { runsAt } from '../server/runnerStore.ts'
export const cli = fileURLToPath(new URL('../build/postie.js', import.meta.url))
export function setup(t: TestContext) {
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
