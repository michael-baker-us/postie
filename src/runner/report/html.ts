import type { Info, Result } from '../../model'
import { elapsed, outcome, type Summary } from '../metrics'
import { entry, text } from './content'
import { viewer } from './viewer'
import css from './report.css?raw'
import logo from '/postie.svg?raw'

export type ReportContext = {
  name?: string
  collection: string
  folder?: string
  environment: string
  iterations: number
  paths: Info[]
}

export function createReport(context: ReportContext, run: Summary, results: Result[], error: string) {
  const { collection, folder, name, environment, iterations, paths } = context
  const title = name || folder || collection
  const scope = [collection, folder].filter(Boolean).join(' / ')
  const date = new Date(run.start)
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
  const nonce = crypto.randomUUID()
  const folders = new Map(
    paths.map(({ node, parents }) => [node.id, parents.map((p) => p.name).join(' / ')]),
  )
  const { total } = run
  const skipped = results.reduce((n, r) => n + r.tests.filter((t) => t.skipped).length, 0)
  const max = results.reduce((n, r) => Math.max(n, r.ms || 0), 1)
  const groups = new Map<number, string[]>()
  results.forEach((r, i) => {
    if (!groups.has(r.iteration)) groups.set(r.iteration, [])
    groups.get(r.iteration)!.push(entry(r, i + 1, folders.get(r.id) || '', max))
  })
  const errors = results.filter((r) => r.error).length
  const filters = ['All', 'Passed', 'Failed', 'Errors', 'Skipped'].map((state) => {
    const count = state === 'All' ? results.length : results.filter((r) => outcome(r) === state).length
    return `<button data-filter="${state}" aria-pressed="${state === 'All'}">${state} <b>${count}</b></button>`
  })
  const metrics = [
    ['Requests sent', total.count, total.failures - errors + ' failed · ' + errors + ' errors'],
    [
      'Tests passed',
      total.passed + ' / ' + total.tests,
      total.tests - total.passed + ' failed · ' + skipped + ' skipped',
    ],
    [
      'Avg. response',
      total.average === null ? '–' : total.average + ' ms',
      total.p95 === null ? 'No timing data' : 'P95 · ' + total.p95 + ' ms',
    ],
    ['Run duration', elapsed(run.duration), run.iterations + ' / ' + iterations + ' iterations started'],
  ]
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${text(title)} · Postie run report</title>
<style nonce="${nonce}">${css}</style></head>
<body><main>
<header>${logo}<b>Postie</b><span>Collection run report</span><button id="print">Print / PDF</button></header>
<div class="heading"><h1>${text(title)}</h1><b class="badge ${run.state}">${run.state}</b></div>
<div class="meta">${title === scope ? '' : '<span>' + text(scope) + '</span>'}
<span>${text(environment)}</span><time>${date.toISOString().replace('T', ' ').replace('Z', ' UTC')}</time></div>
${error ? '<pre class="failure">' + text(error) + '</pre>' : ''}
<section class="stats">${metrics.map(([k, v, hint]) => `<div>${k}<strong>${v}</strong><small>${hint}</small></div>`).join('')}</section>
<nav aria-label="Filter results">${filters.join('')}<input type="search" id="query" aria-label="Search results" placeholder="Search results…">
<select id="iteration" aria-label="Filter iteration"><option value="">All iterations</option>
${[...groups.keys()].map((i) => `<option value="${Number(i)}">Iteration ${Number(i)}</option>`).join('')}</select></nav>
<div class="tools"><span id="count"></span><button id="expand">Expand all</button></div>
<p id="empty" hidden>No matching requests. Try another filter.</p>
${groups.size ? [...groups].map(([i, rows]) => `<section class="iteration"><h2>Iteration ${Number(i)}</h2>${rows.join('')}</section>`).join('') : '<p>No request results were received.</p>'}
<footer>Postie · Generated locally · Common credentials masked. Review details and logs before sharing.</footer>
</main><script nonce="${nonce}">${viewer}</script></body></html>`
  return { name: 'postie-' + slug + '-' + date.toISOString().replace(/[:.]/g, '-') + '.html', html }
}
