#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { root } from '../server/config.ts'
import { start } from '../server/http.ts'
import { help, parse } from './options.ts'
import { inventory, openWorkspace, planRun, validate } from './workspace.ts'
import { execute } from './execute.ts'
import { writeReports } from './reports.ts'
import { assess, printRun } from './results.ts'

async function main(args: string[]) {
  const options = parse(args)
  if (options === 'help') {
    console.log(help)
    return 0
  }
  if (options === 'version') {
    console.log(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version)
    return 0
  }
  if (options.command === 'start') {
    if (!existsSync(join(root, 'dist', 'index.html')))
      throw Error('Build the app first with npm run build.')
    await start(options.workspace)
    return 0
  }
  const ws = openWorkspace(options.workspace)
  if (options.command === 'list') {
    const rows = inventory(ws)
    if (options.json) console.log(JSON.stringify(rows))
    else
      for (const row of rows)
        console.log(
          stripVTControlCharacters(
            [row.type, row.id, [row.path, row.name].filter(Boolean).join(' / ')].join('\t'),
          ),
        )
    return 0
  }
  if (options.command === 'validate') {
    validate(ws)
    const counts = {
      collections: ws.collections.length,
      environments: ws.environments.length,
      configurations: ws.profiles.length,
    }
    console.log(
      options.json
        ? JSON.stringify({ valid: true, ...counts })
        : 'Valid workspace · ' +
            Object.entries(counts)
              .map(([key, count]) => count + ' ' + (count === 1 ? key.slice(0, -1) : key))
              .join(' · '),
    )
    return 0
  }
  const { input, context, profile, collection } = await planRun(ws, options)
  const previous =
    options.compare && profile ? ws.runner({ action: 'history', previous: profile })[0] : undefined
  const run = await execute(input)
  const assessment = assess(run, options, collection, previous)
  for (const file of writeReports(options, context, run, assessment)) console.error('Report:', file)
  if (options.record && profile) {
    ws.runner({ action: 'record', previous: profile, summary: run.summary, source: collection })
    console.error('Recorded history for', stripVTControlCharacters(profile.name))
  }
  printRun(run, assessment, options)
  return run.interrupted || (run.summary.state === 'Complete' ? 0 : 1)
}

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (error) {
  const message = (error as Error).message
  if (process.argv.slice(2).includes('--json')) console.log(JSON.stringify({ error: message }))
  else console.error('Postie:', stripVTControlCharacters(message))
  process.exitCode = 2
}
