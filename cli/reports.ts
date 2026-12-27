import { mkdirSync, renameSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { mask } from '../src/redaction.ts'
import { createReport, type ReportContext } from '../src/runner/report/html.ts'
import type { Options } from './options.ts'
import type { Run, Assessment } from './results.ts'

function xml(value: string) {
  return value
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function junit(title: string, run: Assessment) {
  const cases: string[] = []
  let failures = 0,
    errors = 0,
    skipped = 0
  function add(name: string, ms = 0, failure?: string, error?: string, skip = false) {
    let body = ''
    if (error) {
      errors++
      body = '<error message="' + xml(error) + '"/>'
    } else if (failure) {
      failures++
      body = '<failure message="' + xml(failure) + '">' + xml(failure) + '</failure>'
    } else if (skip) {
      skipped++
      body = '<skipped/>'
    }
    cases.push(
      `  <testcase classname="${xml(title)}" name="${xml(name)}" time="${ms / 1000}">${body}</testcase>`,
    )
  }
  for (const [index, r] of run.results.entries()) {
    const failed = r.tests
      .filter((t) => !t.passed && !t.skipped)
      .map((t) => [t.name, t.error].filter(Boolean).join(' - '))
    if ((r.code ?? 0) >= 400) failed.unshift('HTTP ' + r.code)
    add(
      '#' + (index + 1) + ' · ' + r.name + ' · iteration ' + r.iteration,
      r.ms,
      failed.join('\n') || (r.outcome === 'Failed' ? 'Failed assertion' : ''),
      r.error,
      r.outcome === 'Skipped',
    )
  }
  if (run.error) add('Execution', 0, undefined, run.error)
  for (const issue of run.issues) add('Run checks', 0, issue)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuite name="${xml(title)}" tests="${cases.length}" failures="${failures}" errors="${errors}" skipped="${skipped}" time="${run.summary.duration / 1000}">`,
    ...cases,
    '</testsuite>',
    '',
  ].join('\n')
}

export function writeReports(
  options: Options,
  context: ReportContext,
  run: Run,
  assessment: Assessment,
) {
  const files: string[] = []
  if (!options.reports.length) return files
  mkdirSync(options.reportDir, { recursive: true, mode: 0o700 })
  for (const format of options.reports) {
    const file = join(options.reportDir, 'postie.' + (format === 'junit' ? 'xml' : format))
    const text =
      format === 'html'
        ? createReport(
            context,
            run.summary,
            run.results,
            [run.error, ...assessment.issues].filter(Boolean).join('\n'),
          ).html
        : format === 'json'
          ? JSON.stringify(assessment, null, 2) + '\n'
          : junit(mask(context.name || context.folder || context.collection), assessment)
    const temp = file + '.' + randomUUID() + '.tmp'
    try {
      writeFileSync(temp, text, { mode: 0o600, flag: 'wx' })
      renameSync(temp, file)
    } finally {
      rmSync(temp, { force: true })
    }
    files.push(file)
  }
  return files
}
