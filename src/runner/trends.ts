import type { HistoryRun } from './changes'
import { elapsed } from './metrics'

export const metrics = {
  average: 'Avg. response',
  p95: 'P95 response',
  failureRate: 'Failure rate',
  duration: 'Run duration',
}
export type Metric = keyof typeof metrics
export type TrendRow = ReturnType<typeof historyRows>[number]

export function historyRows(runs: HistoryRun[], request: string) {
  return runs.map((run, i) => {
    const stats = request ? run.requests[request] : run.total
    const previous = runs[i + 1]
    return {
      run,
      stats,
      number: runs.length - i,
      date: new Date(run.start).toLocaleString(),
      changed: !!(run.tree && previous?.tree && run.version !== previous.version),
      average: stats?.average ?? null,
      p95: stats?.p95 ?? null,
      failureRate: stats?.failureRate ?? null,
      duration: run.duration,
    }
  })
}

export function format(value: number | null, key: Metric) {
  if (value === null) return '–'
  if (key === 'duration') return elapsed(value)
  return Number(value.toFixed(2)) + (key === 'failureRate' ? '%' : ' ms')
}

// Four evenly spaced grid intervals. Small failure rates deserve the same
// resolution as timings, with an upper bound of 100%.
function ceiling(high: number, rate: boolean) {
  if (!high) return rate ? 100 : 4
  const step = Math.max(high / 4, rate ? 0.1 : 1)
  const unit = 10 ** Math.floor(Math.log10(step))
  const rounded = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= step)!
  return Math.min(rate ? 100 : Infinity, rounded * unit * 4)
}

export function series(rows: TrendRow[], key: Metric) {
  const values = rows.map((row) => row[key])
  const sorted = values.filter((v) => v !== null).sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length ? (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2 : null
  const high = sorted.at(-1) ?? null
  const max = ceiling(high ?? 0, key === 'failureRate')
  const x = (i: number) => (rows.length === 1 ? 50 : 100 - (100 * i) / (rows.length - 1))
  const y = (value: number) => 100 - (100 * value) / max
  // Keep gaps in both the stroke and fill when a request was not measured.
  let line = '',
    area = '',
    start = 0
  values.forEach((v, i) => {
    if (v === null) return
    if (values[i - 1] == null) start = i
    const point = x(i) + ' ' + y(v)
    line += (start === i ? 'M' : 'L') + point
    area += (start === i ? 'M' + x(i) + ' 100' : '') + 'L' + point
    if (values[i + 1] == null) area += 'L' + x(i) + ' 100Z'
  })
  return { line, area, x, y, max, median, high, low: sorted[0] ?? null }
}
