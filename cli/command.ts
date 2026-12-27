import type { requestWorker } from '../server/requestWorker.ts'
import { inventory, openWorkspace, planRun, validate } from './workspace.ts'
import { execute } from './execute.ts'
import { assess } from './results.ts'
import { exportState, prepareFiles } from './files.ts'
import { terminal } from './terminal.ts'
import { list, plan } from './inventory.ts'
import type { Options } from './options.ts'

export async function command(options: Options, child?: ReturnType<typeof requestWorker>) {
  const ws = await openWorkspace(options)
  if (options.command === 'list') {
    const rows = inventory(ws)
    if (options.json) console.log(JSON.stringify(rows))
    else list(rows, options)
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
  const { input, context, profile, collection, globalVars, expected } = await planRun(ws, options)
  if (options['dry-run']) {
    plan(context, options)
    return 0
  }
  const previous =
    options.compare && profile ? ws.runner({ action: 'history', previous: profile })[0] : undefined
  prepareFiles(options.destinations)
  const view = terminal(context, options, expected)
  const run = await execute(input, child!, options, globalVars, view.update)
  const assessment = assess(run, options, collection, previous)
  view.finish(assessment)
  if (options.reports.length) {
    const { writeReports } = await import('./reports.ts')
    for (const file of writeReports(options, context, run, assessment)) view.notice('Report', file)
  }
  if (run.done) {
    const paths = await exportState(options, collection, input.environment, run.done)
    for (const file of paths) view.notice('Export (may contain secrets)', file)
  }
  if (options.record && profile) {
    ws.runner({ action: 'record', previous: profile, summary: run.summary, source: collection })
    view.notice('Recorded history', profile.name)
  }
  if (options.json) console.log(JSON.stringify(assessment))
  return run.interrupted || (run.summary.state === 'Complete' || options['suppress-exit-code'] ? 0 : 1)
}
