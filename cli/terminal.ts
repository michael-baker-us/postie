import { stripVTControlCharacters } from 'node:util'
import type { ReportContext } from '../src/runner/report/html.ts'
import type { Result } from '../src/model.ts'
import { style, clean } from './style.ts'
import { elapsed, outcome } from '../src/runner/metrics.ts'
import type { Options } from './options.ts'
import type { Assessment } from './results.ts'
const methods = new Map(Object.entries({ GET: 32, POST: 33, PUT: 34, PATCH: 35, DELETE: 31 }))
const delta = (n: number | null, unit = '') => (n === null ? 'n/a' : (n > 0 ? '+' : '') + n + unit)
export function terminal(context: ReportContext, options: Options, expected: number) {
  const hidden = options.silent || options.json
  const { paint, mark, dim, bar, clip, width, rule, sep } = style(options)
  const compact = options.summary || (!options.verbose && expected > 40)
  const tty = process.stdout.isTTY && process.env.TERM !== 'dumb'
  const start = Date.now()
  const paths = new Map(
    context.paths.map((p) => [
      p.node.id,
      p.parents
        .filter((parent) => parent.item)
        .map((parent) => clean(parent.name))
        .join(' / '),
    ]),
  )
  let seen = 0,
    failures = 0,
    lastIteration = 0,
    lastPath = '',
    lastUpdate = 0
  const clear = () => {
    if (tty) process.stdout.write('\r\x1b[2K')
  }
  function progress() {
    if (!tty || hidden) return
    const line =
      bar(seen / expected) +
      '  ' +
      seen +
      '/' +
      expected +
      (width >= 52 ? ' requests  ' + failures + ' failed' : '') +
      (width >= 66 ? '  ' + elapsed(Date.now() - start) : '')
    process.stdout.write('\r' + line + '\x1b[K')
    lastUpdate = Date.now()
  }
  if (!hidden) {
    console.log('\n' + paint(36, 'POSTIE') + '  ' + paint(1, clean(context.name || context.collection)))
    console.log(
      [
        context.name && context.collection,
        context.folder,
        context.environment,
        context.iterations + ' iteration' + (context.iterations === 1 ? '' : 's'),
        expected + ' planned',
      ]
        .filter(Boolean)
        .map((v) => clean(String(v)))
        .join(sep),
    )
    console.log(rule)
    if (width >= 55 && !compact) {
      const left = options['disable-unicode'] ? '       ' : '    '
      console.log(dim(left + 'METHOD  ' + 'REQUEST'.padEnd(width - 40) + ' HTTP      TIME  TESTS'))
    }
    progress()
  }
  const ticking =
    tty && !hidden
      ? setInterval(() => {
          if (Date.now() - lastUpdate >= 400) progress()
        }, 500).unref()
      : undefined
  function update(r: Result) {
    if (hidden) return
    seen++
    const state = outcome(r)
    const failed = state === 'Failed' || state === 'Errors'
    if (failed) failures++
    if (compact && !failed) {
      if (tty && Date.now() - lastUpdate >= 90) progress()
      return
    }
    clear()
    const path = paths.get(r.id) ?? ''
    if (lastIteration !== r.iteration || lastPath !== path) {
      const title = [
        context.iterations > 1 ? 'Iteration ' + r.iteration + '/' + context.iterations : '',
        path === context.folder || path === context.collection ? '' : path,
      ]
        .filter(Boolean)
        .join(sep)
      if (title) console.log(paint(1, title))
      lastIteration = r.iteration
      lastPath = path
    }
    const method = clean(r.method)
    const name = clip(clean(r.name), Math.max(10, width - 40))
    const time = r.ms == null ? '-' : elapsed(r.ms)
    const status = String(r.code ?? (r.skipped ? 'skip' : 'err'))
    const tests = r.tests.filter((t) => !t.skipped)
    const counts = tests.length ? tests.filter((t) => t.passed).length + '/' + tests.length : ''
    const methodColor = methods.get(method) ?? 36
    const label = paint(methodColor, method.padEnd(7)) + ' ' + name.padEnd(Math.max(10, width - 40))
    const right = [
      paint(failed ? 31 : 32, status.padStart(4)),
      time.padStart(9),
      counts.padStart(6),
    ].join(' ')
    console.log(
      '  ' +
        mark(state) +
        ' ' +
        (width < 55
          ? paint(methodColor, method) + ' ' + name + ' ' + status + ' ' + time
          : label + ' ' + right
        ).trimEnd(),
    )
    if (r.error) console.log('      ' + paint(31, clean(r.error)))
    for (const t of r.tests) {
      if (!options.verbose && (t.passed || t.skipped)) continue
      console.log(
        '      ' + mark(t.skipped ? 'Skipped' : t.passed ? 'Passed' : 'Failed') + ' ' + clean(t.name),
      )
      if (t.error) console.log('        ' + clean(t.error))
    }
    if (options.verbose) {
      console.log(dim('      ' + (r.bytes ?? 0) + ' bytes'))
      for (const log of r.logs) console.log('      ' + dim(clean(log)))
    }
    if (options.command === 'send' && r.body)
      console.log(stripVTControlCharacters(r.body).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, ''))
    progress()
  }
  function finish({ summary, results, error, issues, comparison }: Assessment) {
    clearInterval(ticking)
    if (hidden) return
    clear()
    const t = summary.total
    const skipped = results.filter((r) => r.outcome === 'Skipped').length
    const passed = results.length - skipped - t.failures
    const state = summary.state === 'Complete' ? 'PASSED' : summary.state.toUpperCase()
    if ((seen && !compact) || failures) console.log(rule)
    console.log(
      paint(state === 'PASSED' ? 32 : 31, state) +
        '  ' +
        [
          passed + ' passed',
          t.failures + ' failed',
          skipped + ' skipped',
          t.passed + '/' + t.tests + ' assertions',
        ].join(sep),
    )
    console.log(
      [
        elapsed(summary.duration) + ' total',
        'avg ' + (t.average ?? '-') + ' ms',
        'p95 ' + (t.p95 ?? '-') + ' ms',
        seen + '/' + expected + ' planned',
      ].join(sep),
    )
    if (error) console.log(paint(31, clean(error)))
    for (const issue of issues) console.log(paint(31, issue))
    if (t.failures && seen > 6) {
      console.log('\n' + paint(31, 'Failures'))
      for (const r of results
        .filter((r) => r.outcome === 'Failed' || r.outcome === 'Errors')
        .slice(0, 5)) {
        const message = r.error ?? r.tests.find((t) => !t.passed && !t.skipped)?.name ?? 'HTTP ' + r.code
        console.log('  ' + clean(r.name) + sep + 'iteration ' + r.iteration + sep + clean(message))
      }
      if (t.failures > 5) console.log('  + ' + (t.failures - 5) + ' more')
    }
    const slowest = Object.entries(summary.requests)
      .filter(([, row]) => row.average !== null)
      .sort((a, b) => b[1].average! - a[1].average!)
      .slice(0, 3)
    if (slowest.length > 1 && options.command === 'run') {
      console.log('\n' + paint(1, 'Slowest requests') + dim('  average'))
      const names = new Map(results.map((r) => [r.id, r.name]))
      for (const [id, stats] of slowest) {
        const ms = stats.average!
        console.log(
          '  ' +
            paint(33, bar(ms / Math.max(1, slowest[0][1].average!))) +
            ' ' +
            (ms + ' ms').padStart(8) +
            '  ' +
            clip(clean(names.get(id) ?? id), width - 27),
        )
      }
    }
    if (comparison) {
      console.log('\n' + paint(1, 'Change since ' + new Date(comparison.start).toISOString()))
      console.log(
        [
          'avg ' + delta(comparison.averageDelta, ' ms'),
          'p95 ' + delta(comparison.p95Delta, ' ms'),
          'failures ' + delta(comparison.failuresDelta),
        ].join(sep),
      )
      console.log(
        comparison.collectionChanged === null
          ? 'No previous collection fingerprint'
          : comparison.collectionChanged
            ? 'Collection changed'
            : 'Collection unchanged',
      )
      for (const change of comparison.changes)
        console.log('  ' + clean(change.name) + sep + change.fields.join(', '))
    } else if (options.compare) console.log('No recorded run to compare.')
    console.log()
  }
  return {
    update,
    finish,
    notice(label: string, file: string) {
      if (!options.silent) console.error(label + '  ' + clean(file))
    },
  }
}
