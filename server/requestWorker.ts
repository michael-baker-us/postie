import { fork } from 'node:child_process'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { root } from './config.ts'

// Keep UI and CLI scripts in the same restricted, disposable process.
export function requestWorker(download = false, start = fork, quiet = false) {
  const source = import.meta.url.endsWith('.ts')
  const file = new URL(source ? 'worker.ts' : 'worker.js', import.meta.url)
  const modules = path.join(root, 'node_modules')
  // npm may hoist only some transitive dependencies into the host project.
  // Global installs keep their own dependencies under Postie's package.
  const parent = path.dirname(root)
  const hoisted =
    !source &&
    path.basename(parent) === 'node_modules' &&
    (existsSync(path.join(parent, '..', 'package.json')) ||
      !existsSync(path.join(modules, 'postman-runtime')))
      ? ['--allow-fs-read=' + parent]
      : []
  return start(file, [], {
    env: {},
    stdio: [
      'ignore',
      download ? 'pipe' : quiet ? 'ignore' : 'inherit',
      quiet ? 'ignore' : 'inherit',
      'ipc',
    ],
    execArgv: [
      ...(source ? ['--experimental-strip-types', '--disable-warning=ExperimentalWarning'] : []),
      '--permission',
      '--allow-worker',
      '--allow-fs-read=' + modules,
      ...hoisted,
      '--allow-fs-read=' + path.dirname(fileURLToPath(file)),
      '--allow-fs-read=' + path.join(root, 'package.json'),
    ],
  })
}
