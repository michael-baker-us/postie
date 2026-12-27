import type { Result } from '../../model'
import { elapsed, outcome, type Summary } from '../metrics'
import { method, text } from './content'

export const states = ['Passed', 'Failed', 'Errors', 'Skipped'] as const
export type Counts = Record<(typeof states)[number], number>

function metrics(run: Summary, planned: number, counts: Counts, skippedTests: number) {
  const { total } = run
  const graded = counts.Passed + counts.Failed + counts.Errors
  const rate = graded ? (100 * counts.Passed) / graded : 0
  const percent = !graded ? '–' : rate > 99.9 && rate < 100 ? '&gt;99.9%' : Number(rate.toFixed(1)) + '%'
  const tests = total.tests ? total.passed + ' <span>/ ' + total.tests + '</span>' : '–'
  return `<section class="stats card" aria-label="Run totals">
    <div class="rate"><svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="17" stroke="${counts.Failed + counts.Errors ? 'var(--bad)' : 'var(--line)'}"/>
      <circle cx="20" cy="20" r="17" stroke="var(--good)" pathLength="100" stroke-dasharray="${rate} 100"/>
    </svg><div>Request pass rate<strong>${percent}</strong><small>${counts.Passed} of ${graded} passed · ${counts.Skipped} skipped</small></div></div>
    <div>Tests passed<strong>${tests}</strong><small>${total.tests - total.passed} failed · ${skippedTests} skipped</small></div>
    <div>Avg. response<strong>${total.average === null ? '–' : total.average + ' ms'}</strong><small>${total.p95 === null ? 'No timing data' : '95th percentile · ' + total.p95 + ' ms'}</small></div>
    <div>Run duration<strong>${elapsed(run.duration)}</strong><small>${run.iterations} of ${planned} iterations started</small></div>
  </section>`
}

function issue(r: Result, index: number) {
  const test = r.tests.find((t) => !t.passed && !t.skipped)
  const label = r.error ? 'Error' : (r.code ?? 0) >= 400 ? Number(r.code) : 'Test'
  const reason = r.error || test?.error || test?.name || r.status || 'Request failed'
  return `<button class="issue" data-jump="${index}">
    <span class="badge Failed">${label}</span>
    <span><b>${text(r.name)}</b><small>${text(reason).slice(0, 250)}</small></span>
    <small>Iter. ${Number(r.iteration)}</small>
  </button>`
}

function peaks(results: Result[]) {
  const slowest = new Map<string, number>()
  results.forEach((r, i) => {
    const last = slowest.get(r.id)
    if (!r.skipped && Number.isFinite(r.ms) && (last === undefined || results[last].ms < r.ms))
      slowest.set(r.id, i)
  })
  const top = [...slowest.values()].sort((a, b) => results[b].ms - results[a].ms).slice(0, 4)
  if (!top.length) return ''
  return `<section class="card peaks"><h2>Slowest requests <small>Peak per request</small></h2>
  ${top
    .map((i) => {
      const r = results[i]
      return `<button data-jump="${i}">
      ${method(r)}<span>${text(r.name)}</span>
      <meter aria-hidden="true" min="0" max="${Math.max(1, results[top[0]].ms)}" value="${r.ms}"></meter>
      <b>${r.ms} ms</b></button>`
    })
    .join('')}</section>`
}

export function overview(run: Summary, planned: number, results: Result[], counts: Counts) {
  const skippedTests = results.reduce((n, r) => n + r.tests.filter((t) => t.skipped).length, 0)
  const problems = counts.Failed + counts.Errors
  const issues: string[] = []
  const codes = new Map<number, number>()
  results.forEach((r, i) => {
    if (issues.length < 3 && ['Failed', 'Errors'].includes(outcome(r))) issues.push(issue(r, i))
    if (r.code) codes.set(r.code, (codes.get(r.code) || 0) + 1)
  })
  const insight = problems
    ? `<section class="card problems">
    <h2>Needs attention <b class="badge Failed">${problems}</b><button class="link" id="issues">Review all →</button></h2>
    ${issues.join('')}</section>`
    : codes.size
      ? `<section class="card codes"><h2>HTTP responses <small>${run.total.count} requests sent</small></h2>
    ${[...codes].map(([code, n]) => `<div><b>${Number(code)}</b><meter aria-label="HTTP ${Number(code)}" max="${run.total.count}" value="${n}"></meter><span>${n}</span></div>`).join('')}</section>`
      : ''
  return (
    metrics(run, planned, counts, skippedTests) +
    `<div class="insights">${insight}${peaks(results)}</div>`
  )
}
