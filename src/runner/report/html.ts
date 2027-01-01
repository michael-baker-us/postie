import type { Info, Result } from '../../model'
import { outcome, type Summary } from '../metrics'
import { entry, text } from './content'
import { overview, states, type Counts } from './overview'
import dashboard from './overview.css?raw'
import { viewer } from './viewer'
import details from './results.css?raw'
import css from './report.css?raw'
import logo from '/postie.svg?raw'
import license from '../../../LICENSE?raw'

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
  const counts: Counts = { Passed: 0, Failed: 0, Errors: 0, Skipped: 0 }
  const first = new Map<string, number>()
  const attempts = new Map<string, number>()
  const max = results.reduce((n, r) => Math.max(n, r.ms || 0), 1)
  const groups = new Map<number, string[]>()
  results.forEach((r, i) => {
    counts[outcome(r)]++
    if (!first.has(r.id)) first.set(r.id, i)
    if (!groups.has(r.iteration)) {
      groups.set(r.iteration, [])
      attempts.clear()
    }
    const attempt = (attempts.get(r.id) || 0) + 1
    attempts.set(r.id, attempt)
    groups
      .get(r.iteration)!
      .push(entry(r, i + 1, folders.get(r.id) || '', max, first.get(r.id)!, attempt))
  })
  const filters = (['All', ...states] as const).map((state) => {
    const count = state === 'All' ? results.length : counts[state]
    return `<button data-filter="${state}" aria-pressed="${state === 'All'}">${state} <b>${count}</b></button>`
  })
  const html = `<!doctype html>
<!--
${license.trim()}
-->
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${text(title)} · Postie run report</title>
<style nonce="${nonce}">${details}
${css}
${dashboard}</style></head>
<body><main id="top">
<header>${logo}<b>Postie</b><span>Collection run report</span><button id="print"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6z"/></svg>Print / PDF</button></header>
<div class="heading"><h1>${text(title)}</h1><b class="badge ${run.state}">${run.state}</b></div>
<div class="meta">${title === scope ? '' : '<span>' + text(scope) + '</span>'}
<span>${text(environment)}</span><time>${date.toISOString().slice(0, 19).replace('T', ' · ') + ' UTC'}</time></div>
${error ? '<pre class="failure">' + text(error) + '</pre>' : ''}
${overview(run, iterations, results, counts)}
<div class="results"><h2>Request results</h2><span id="count" aria-live="polite"></span><button id="expand" class="link">Expand all</button></div>
<nav aria-label="Filter results"><div class="filters">${filters.join('')}</div>
<input type="search" id="query" aria-label="Search results" placeholder="Search requests, tests, bodies…">
<select id="iteration" aria-label="Filter iteration"><option value="">All iterations</option>
${[...groups.keys()].map((i) => `<option value="${Number(i)}">Iteration ${Number(i)}</option>`).join('')}</select>
<button id="reset" class="link" hidden>Reset</button><a href="#top" aria-label="Back to overview">↑</a></nav>
<p id="empty" hidden>No matching requests. Try another filter.</p>
${groups.size ? [...groups].map(([i, rows]) => `<section class="iteration"><h2><span>Iteration ${Number(i)}</span><small>Tests</small><small>Outcome</small><small>HTTP</small><small>Response time</small></h2>${rows.join('')}</section>`).join('') : '<p>No request results were received.</p>'}
<footer>Postie · Generated locally · Common credentials masked. Review details and logs before sharing.</footer>
</main><script nonce="${nonce}">${viewer}</script></body></html>`
  return { name: 'postie-' + slug + '-' + date.toISOString().replace(/[:.]/g, '-') + '.html', html }
}
