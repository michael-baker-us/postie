#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { root } from '../server/config.ts'
import { requestWorker } from '../server/requestWorker.ts'
import { parse, workspaceDirectory } from './options.ts'
import { help } from './help.ts'

async function main(args: string[]) {
  if (args[0] === 'newman') {
    if (!args[1] || ['help', '--help', '-h'].includes(args[1])) {
      console.log(help('newman'))
      return 0
    }
    const { newman, workspaceCommand } = await import('../server/newman.ts')
    return args[1] === 'saved'
      ? workspaceCommand(workspaceDirectory(), 'run', args[2], ...args.slice(3))
      : newman(args.slice(1))
  }
  const options = parse(args)
  if (options === 'version') {
    console.log(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version)
    return 0
  }
  if ('topic' in options) {
    console.log(help(options.topic))
    return 0
  }
  if (options.command === 'start') {
    if (!existsSync(join(root, 'dist', 'index.html')))
      throw Error('Build the app first with npm run build.')
    const { start } = await import('../server/http.ts')
    await start(options.workspace)
    return 0
  }
  // Start the restricted worker while the CLI loads and checks local files.
  // No collection or script reaches the worker until all preflight checks pass.
  const child =
    !options['dry-run'] && (options.command === 'run' || options.command === 'send')
      ? requestWorker(false, undefined, true)
      : undefined
  let failure: Error | undefined
  child?.once('error', (err) => {
    failure = err
  })
  try {
    const { command } = await import('./command.ts')
    if (failure) throw failure
    return await command(options, child)
  } finally {
    child?.kill()
  }
}
const args = process.argv.slice(2)
try {
  process.exitCode = await main(args)
} catch (error) {
  const message =
    (error as Error).message +
    ((error as NodeJS.ErrnoException).code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION'
      ? ' See postie run --help or postie newman run --help for compatibility options.'
      : '')
  if (args.includes('--json')) console.log(JSON.stringify({ error: message }))
  else if (!args.includes('--silent')) console.error('Postie:', stripVTControlCharacters(message))
  process.exitCode = 2
}
