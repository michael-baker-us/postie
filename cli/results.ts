import { mask } from '../src/redaction.ts'
import { outcome } from '../src/runner/metrics.ts'
import { changes, type HistoryRun } from '../src/runner/changes.ts'
import { collectionVersion } from '../server/collectionVersion.ts'
import type { Entry } from '../src/model.ts'
import type { Options } from './options.ts'
import type { execute } from './execute.ts'

export type Run = Awaited<ReturnType<typeof execute>>
const difference = (value: number | null, old: number | null) =>
  value === null || old === null ? null : value - old

function compare(run: Run, collection: Entry, previous: HistoryRun) {
  const { total } = run.summary
  const now = collectionVersion(collection)
  return {
    start: previous.start,
    averageDelta: difference(total.average, previous.total.average),
    p95Delta: difference(total.p95, previous.total.p95),
    failuresDelta: total.failures - previous.total.failures,
    collectionChanged: previous.version ? previous.version !== now.version : null,
    changes: previous.tree
      ? changes(previous.tree, now.tree).map(({ item, fields }) => ({
          id: item.id,
          name: mask(item.name),
          fields,
        }))
      : [],
  }
}

export function assess(run: Run, options: Options, collection: Entry, previous?: HistoryRun) {
  const { summary, results, error } = run
  const issues: string[] = []
  const { average, p95 } = summary.total
  function threshold(label: string, value: number | null, max?: number) {
    if (max === undefined) return
    if (value === null) issues.push(label + ' unavailable')
    else if (value > max) issues.push(label + ' ' + value + ' ms exceeded ' + max + ' ms')
  }
  threshold('p95', p95, options.maxP95)
  threshold('Average', average, options.maxAverage)
  if (!results.length && !error) issues.push('No request results received.')
  if (issues.length && summary.state === 'Complete') summary.state = 'Failed'
  // Machine summaries omit URLs, cookies, payloads and logs. Detailed exchanges
  // belong in the opt-in HTML report, subject to the configuration's retention rules.
  const rows = results.map((r) => ({
    id: r.id,
    name: mask(r.name),
    iteration: r.iteration,
    method: r.method,
    code: r.code,
    ms: r.ms,
    bytes: r.bytes,
    outcome: outcome(r),
    error: r.error && mask(r.error),
    tests: r.tests.map((t) => ({ ...t, name: mask(t.name), error: t.error && mask(t.error) })),
  }))
  return {
    summary,
    results: rows,
    issues,
    error: error ? mask(error) : undefined,
    comparison: previous ? compare(run, collection, previous) : undefined,
  }
}
export type Assessment = ReturnType<typeof assess>
