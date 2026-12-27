import { parseArgs } from 'node:util'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export const help = `Postie · local HTTP client

  postie list                                 List saved names and IDs
  postie validate                             Check the workspace without sending requests
  postie send <request> [--collection <name>] Send one request and print the response
  postie run <collection> [--folder <name>]   Run a collection or folder
  postie run --config <name>                  Use a saved runner configuration
  postie start                                Open the local server on PORT (default 3210)

Select by exact name or ID. Use --workspace <directory> or POSTIE_HOME to
choose a workspace. Otherwise use the current workspace or ./workspace.

Run and send options
  -e, --environment <name>   Saved environment name or ID
      --timeout <ms>         Per-request timeout (default 30000)
      --report <formats>     Comma-separated html,json,junit
      --report-dir <dir>     Output directory (default ./postie-reports)
      --max-p95 <ms>         Fail when p95 response time exceeds this value
      --max-average <ms>     Fail when mean response time exceeds this value

Run options
  -d, --data <file>          CSV or JSON iteration data
  -n, --iterations <count>   1–1000 iterations
      --delay <ms>           Delay between requests, 0–60000
      --stop                 Stop on the first test failure
      --compare              Compare with the last recorded run of --config
      --record               Add this run to the configuration's local history

Use --json for machine-readable output, --help for help, --version for version.
Exit codes: 0 success, 1 failed run or threshold, 2 input or setup error.`

const options = {
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  workspace: { type: 'string', short: 'w' },
  json: { type: 'boolean' },
  collection: { type: 'string' },
  config: { type: 'string' },
  folder: { type: 'string' },
  environment: { type: 'string', short: 'e' },
  timeout: { type: 'string' },
  data: { type: 'string', short: 'd' },
  iterations: { type: 'string', short: 'n' },
  delay: { type: 'string' },
  stop: { type: 'boolean' },
  record: { type: 'boolean' },
  compare: { type: 'boolean' },
  report: { type: 'string' },
  'report-dir': { type: 'string' },
  'max-p95': { type: 'string' },
  'max-average': { type: 'string' },
} as const

function number(key: string, value: string | undefined, min: number, max: number) {
  if (value === undefined) return
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    throw Error('Expected --' + key + ' between ' + min + ' and ' + max + '.')
  return Number(value)
}

export function parse(args: string[]) {
  const { values, positionals, tokens } = parseArgs({
    args,
    options,
    allowPositionals: true,
    tokens: true,
  })
  const [command, target] = positionals
  if (values.help || command === 'help' || !args.length) return 'help'
  if (values.version) return 'version'
  if (!['list', 'validate', 'run', 'send', 'start'].includes(command))
    throw Error('Choose a command. See postie --help.')
  const running = command === 'run'
  const sending = command === 'send'
  const allowed = new Set(['workspace'])
  if (command !== 'start') allowed.add('json')
  if (running || sending)
    for (const key of ['environment', 'timeout', 'report', 'report-dir', 'max-p95', 'max-average'])
      allowed.add(key)
  if (sending) allowed.add('collection')
  if (running)
    for (const key of ['config', 'folder', 'data', 'iterations', 'delay', 'stop', 'record', 'compare'])
      allowed.add(key)
  for (const token of tokens) {
    if (token.kind !== 'option') continue
    if (!allowed.delete(token.name)) throw Error('Unexpected or repeated option ' + token.rawName)
    if (token.value !== undefined && !token.value.trim())
      throw Error('Missing value for ' + token.rawName)
  }
  if (running && (Boolean(target) === Boolean(values.config) || (values.config && values.folder)))
    throw Error('Choose a collection with an optional --folder, or use --config.')
  if (sending && !target) throw Error('Specify a request to send.')
  if (positionals.length > (running || sending ? 2 : 1))
    throw Error('Unexpected arguments. See postie --help.')
  if ((values.record || values.compare) && !values.config)
    throw Error('--record and --compare require --config.')
  const reports = values.report?.split(',').map((name) => name.trim()) ?? []
  if (reports.some((name) => !['html', 'json', 'junit'].includes(name)))
    throw Error('Choose html, json or junit for --report.')
  if (values['report-dir'] && !reports.length) throw Error('--report-dir requires --report.')
  return {
    ...values,
    command,
    target,
    workspace: resolve(
      values.workspace || process.env.POSTIE_HOME || (existsSync('collections') ? '.' : 'workspace'),
    ),
    reports: [...new Set(reports)],
    reportDir: values['report-dir'] ?? 'postie-reports',
    iterations: number('iterations', values.iterations, 1, 1000),
    delay: number('delay', values.delay, 0, 60000),
    timeout: number('timeout', values.timeout, 1, 300000) ?? 30000,
    maxP95: number('max-p95', values['max-p95'], 0, Number.MAX_SAFE_INTEGER),
    maxAverage: number('max-average', values['max-average'], 0, Number.MAX_SAFE_INTEGER),
  }
}
export type Options = Exclude<ReturnType<typeof parse>, string>
