import { failed, type Result } from '../model'

export function outcome(r: Result) {
  if (r.error) return 'Errors'
  if (r.skipped) return 'Skipped'
  if (failed(r) || (r.code ?? 0) >= 400) return 'Failed'
  if (r.tests.length && r.tests.every((t) => t.skipped)) return 'Skipped'
  return 'Passed'
}

export function elapsed(ms: number) {
  return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s'
}

export const mean = (values: number[]) =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null

function stats(results: Result[]) {
  const values = results
    .map((r) => r.ms)
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  const tests = results.flatMap((r) => r.tests).filter((t) => !t.skipped)
  const count = results.length
  const failures = results.filter((r) => ['Errors', 'Failed'].includes(outcome(r))).length
  return {
    count,
    tests: tests.length,
    passed: tests.filter((t) => t.passed).length,
    failures,
    average: mean(values),
    p95: values[Math.ceil(values.length * 0.95) - 1] ?? null,
    failureRate: count ? Math.round((1000 * failures) / count) / 10 : null,
  }
}

export function summarize(results: Result[], start: number, duration: number, state: RunState) {
  const sent = results.filter((r) => !r.skipped)
  const groups = new Map<string, Result[]>()
  for (const result of sent) {
    if (!groups.has(result.id)) groups.set(result.id, [])
    groups.get(result.id)!.push(result)
  }
  const total = stats(sent)
  return {
    start,
    duration: Math.round(duration),
    state: state === 'Complete' && total.failures ? 'Failed' : state,
    iterations: results.at(-1)?.iteration ?? 0,
    total,
    requests: Object.fromEntries([...groups].map(([id, rows]) => [id, stats(rows)])),
  }
}

export type Summary = ReturnType<typeof summarize>

export type RunState = 'Complete' | 'Stopped' | 'Error'
