import { parseArgs } from 'node:util'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const flag = { type: 'boolean' } as const
const value = { type: 'string' } as const
const repeated = { ...value, multiple: true } as const
const output = { color: value, 'disable-unicode': flag }
const execution = {
  ...output,
  environment: { ...value, short: 'e' },
  globals: { ...value, short: 'g' },
  'env-var': repeated,
  'global-var': repeated,
  'cookie-jar': value,
  'export-environment': value,
  'export-globals': value,
  'export-collection': value,
  'export-cookie-jar': value,
  timeout: value,
  'timeout-request': value,
  'timeout-script': value,
  'ignore-redirects': flag,
  'suppress-exit-code': { ...flag, short: 'x' },
  'reporter-json-export': value,
  'reporter-junit-export': value,
  'reporter-html-export': value,
  report: { ...value, short: 'r' },
  reporters: value,
  'report-dir': value,
  'max-p95': value,
  'max-average': value,
  silent: flag,
  verbose: flag,
  summary: flag,
} as const
const run = {
  'dry-run': flag,
  config: value,
  folder: repeated,
  data: { ...value, short: 'd' },
  'iteration-data': value,
  iterations: { ...value, short: 'n' },
  'iteration-count': value,
  delay: value,
  'delay-request': value,
  stop: flag,
  bail: flag,
  record: flag,
  compare: flag,
} as const
const options = {
  ...execution,
  ...run,
  collection: value,
  workspace: { ...value, short: 'w' },
  json: flag,
  help: { ...flag, short: 'h' },
  version: { ...flag, short: 'v' },
} as const

function number(key: string, value: string | undefined, min: number, max = 2147483647) {
  if (value === undefined) return
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    throw Error('Expected --' + key + ' between ' + min + ' and ' + max + '.')
  return Number(value)
}
function alias<T>(a: T, b: T) {
  if (a !== undefined && b !== undefined) throw Error('Use only one spelling of each option.')
  return a ?? b
}
export function workspaceDirectory(directory?: string) {
  return resolve(directory || process.env.POSTIE_HOME || (existsSync('collections') ? '.' : 'workspace'))
}

export function parse(args: string[]) {
  // parseArgs does not accept optional values on boolean flags.
  const normalized = [...args]
  const bailIndex = args.findIndex((arg) => arg === '--bail' || arg.startsWith('--bail='))
  let modifiers: string[] = []
  if (bailIndex >= 0) {
    const inline = args[bailIndex] !== '--bail'
    const modifier = inline ? args[bailIndex].slice(7) : args[bailIndex + 1]
    if (inline || /^(folder|failure)(,(folder|failure))*$/.test(modifier ?? '')) {
      modifiers = modifier.split(',')
      if (modifiers.some((m) => m !== 'folder' && m !== 'failure'))
        throw Error('Use --bail, --bail failure or --bail folder.')
      normalized.splice(bailIndex, inline ? 1 : 2, '--bail')
    }
  }
  const {
    values: v,
    positionals,
    tokens,
  } = parseArgs({ args: normalized, options, allowPositionals: true, tokens: true })
  const [command, target] = positionals
  if (v.version) return 'version'
  if (v.help || command === 'help' || !args.length)
    return { topic: command === 'help' ? target : command }
  const running = command === 'run',
    sending = command === 'send'
  if (!running && !sending && !['start', 'list', 'validate'].includes(command))
    throw Error('Choose a command. See postie --help.')
  const allowed = new Set(['workspace'])
  if (command !== 'start') allowed.add('json')
  for (const key of Object.keys(running || sending ? execution : command === 'list' ? output : {}))
    allowed.add(key)
  if (running) for (const key of Object.keys(run)) allowed.add(key)
  if (sending) allowed.add('collection')
  for (const token of tokens) {
    if (token.kind !== 'option') continue
    if (!allowed.has(token.name))
      throw Error('Unexpected or repeated option ' + token.rawName + ' for ' + command + '.')
    if (!('multiple' in options[token.name as keyof typeof options])) allowed.delete(token.name)
    if (token.value !== undefined && !token.value.trim())
      throw Error('Missing value for ' + token.rawName)
  }
  if (running && (Boolean(target) === Boolean(v.config) || (v.config && v.folder)))
    throw Error('Choose a collection with an optional --folder, or use --config.')
  if (sending && !target) throw Error('Specify a request to send.')
  if (positionals.length > (running || sending ? 2 : 1))
    throw Error('Unexpected arguments. See postie ' + command + ' --help.')
  if ((v.record || v.compare) && !v.config) throw Error('--record and --compare require --config.')
  if ([v.json, v.silent, v.summary, v.verbose].filter(Boolean).length > 1)
    throw Error('Choose one of --json, --silent, --summary or --verbose.')
  if (v.color && !['auto', 'on', 'off'].includes(v.color))
    throw Error('Choose auto, on or off for --color.')
  const formats =
    alias(v.report, v.reporters)
      ?.split(',')
      .map((name) => name.trim()) ?? []
  if (formats.some((name) => !['cli', 'html', 'json', 'junit'].includes(name)))
    throw Error('Choose cli, html, json or junit. For external reporters use postie newman run.')
  const reports = [...new Set(formats.filter((name) => name !== 'cli'))]
  if (v['report-dir'] && !reports.length) throw Error('--report-dir requires a file report.')
  const data = alias(v.data, v['iteration-data'])
  const reportDir = v['report-dir'] ?? 'postie-reports'
  const reportFiles: Record<string, string> = {}
  for (const format of ['json', 'html', 'junit'] as const) {
    const file = v[`reporter-${format}-export` as const]
    if (file && !reports.includes(format)) throw Error('Select ' + format + ' with --report first.')
    reportFiles[format] = file ?? resolve(reportDir, 'postie.' + (format === 'junit' ? 'xml' : format))
  }
  const destinations = [
    ...reports.map((f) => reportFiles[f]),
    v['export-environment'],
    v['export-collection'],
    v['export-globals'],
    v['export-cookie-jar'],
  ]
    .filter((p): p is string => !!p)
    .map((p) => resolve(p))
  if (new Set(destinations).size !== destinations.length)
    throw Error('Use different paths for each report and export.')
  if (v['dry-run'] && (destinations.length || v.record || v.compare || v.silent))
    throw Error('A dry run only shows the plan. Remove output files, history and --silent.')
  return {
    ...v,
    command,
    target,
    workspace: workspaceDirectory(v.workspace),
    reports,
    reportFiles,
    destinations,
    data,
    stop: alias(v.stop, modifiers.length ? modifiers.includes('failure') : v.bail),
    abortOnError: modifiers.includes('folder'),
    iterations: number('iterations', alias(v.iterations, v['iteration-count']), 1, 1000),
    delay: number('delay', alias(v.delay, v['delay-request']), 0, 60000),
    timeout: number('timeout', v.timeout, 1) ?? 1800000,
    requestTimeout: number('timeout-request', v['timeout-request'], 1, 300000) ?? 30000,
    scriptTimeout: number('timeout-script', v['timeout-script'], 1) ?? 5000,
    maxP95: number('max-p95', v['max-p95'], 0),
    maxAverage: number('max-average', v['max-average'], 0),
  }
}
export type Options = Exclude<ReturnType<typeof parse>, string | { topic: string | undefined }>
