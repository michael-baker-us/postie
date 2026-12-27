import { demo, development, firstRequest, samples } from '../server/demo.ts'
import { resolveCapture } from '../server/resolveCapture.ts'
import { download } from '../src/api'
import { contentType } from '../src/editor/contentType'
import {
  failed,
  flatten,
  type DetailRule,
  type Entry,
  type Execution,
  type Result,
  type Row,
} from '../src/model'
import { origin } from './workspace'

function replaceVariables(rows: Row[], data?: object) {
  const values = new Map(rows.filter((r) => !r.disabled).map((r) => [r.key, r.value]))
  for (const [key, value] of Object.entries(data ?? {})) values.set(key, String(value))
  values.set('postieOrigin', origin)
  const resolve = (text: string, depth = 0): string =>
    text.replace(/{{\s*([^{}]+?)\s*}}/g, (token, key) => {
      if (key === '$uuid' || key === '$guid') return crypto.randomUUID()
      if (key === '$timestamp') return String(Math.floor(Date.now() / 1000))
      if (key === '$isoTimestamp') return new Date().toISOString()
      if (key === '$randomInt') return String(Math.floor(Math.random() * 1001))
      const value = values.get(key)
      return value === undefined || depth >= 4 ? token : resolve(value, depth + 1)
    })
  return resolve
}

function retain(rule: DetailRule, result: Result) {
  return (
    rule === 'all' ||
    (rule === 'failed' && (failed(result) || (result.code ?? 0) >= 400)) ||
    (Array.isArray(rule) && rule.includes(result.id))
  )
}

function capture(node: Entry, result: Result, body: unknown, environment: Row[], variables: Row[]) {
  for (const { key, scope, source } of node.captures ?? []) {
    const value =
      source.kind === 'json'
        ? resolveCapture(body, source).value
        : source.kind === 'body'
          ? result.body
          : result.headers.filter((h) => h.key.toLowerCase() === source.header.toLowerCase())[
              source.index
            ]?.value
    if (value === undefined) continue
    const rows = scope === 'environment' ? environment : variables
    const row = { key, value: typeof value === 'string' ? value : JSON.stringify(value) }
    const existing = rows.find((r) => !r.disabled && r.key === key)
    if (existing) existing.value = row.value
    else rows.push(row)
  }
}

function respond(node: Entry, iteration: number, resolve: (text: string) => string, ms: number): Result {
  const request = node.request!
  const url = new URL(resolve(request.url))
  const pathVariables = new Map(
    node.pathVariables?.filter((v) => !v.disabled).map((v) => [v.key, v.value]),
  )
  url.pathname = url.pathname.replace(/\/:([^/]+)/g, (part, key) =>
    pathVariables.has(key) ? '/' + encodeURIComponent(resolve(pathVariables.get(key)!)) : part,
  )
  if (url.origin !== origin || !url.pathname.startsWith('/demo/'))
    throw Error('Demo only. Use a sample request or run Postie locally to contact another API.')
  const { auto, manual, disabled, omitted } = contentType(node)
  const raw = omitted ? '' : resolve(request.body?.raw ?? '')
  const headers = request.header
    .filter((h) => !h.disabled)
    .map((h) => ({ ...h, value: resolve(h.value) }))
  if (auto && !manual && !disabled) headers.push({ key: 'Content-Type', value: auto })
  const payload = raw && auto === 'application/json' ? JSON.parse(raw) : {}
  const [code, data] = demo(url, request.method, payload)
  const body = JSON.stringify(data)
  // Check the built-in example directly. Never evaluate user-supplied JavaScript.
  const example =
    node.id === firstRequest.id && JSON.stringify(node.event) === JSON.stringify(firstRequest.event)
  return {
    id: node.id,
    name: node.name,
    method: request.method,
    url: url.href,
    iteration,
    ms,
    code,
    status: code === 200 ? 'OK' : code === 201 ? 'Created' : 'Not Found',
    body,
    bytes: new TextEncoder().encode(body).length,
    headers: [{ key: 'Content-Type', value: 'application/json' }],
    requestDetails: { headers, body: raw },
    tests: example
      ? [
          { name: 'Status code is 200', passed: code === 200 },
          {
            name: 'Products are returned as an array',
            passed: 'data' in data && Array.isArray(data.data),
          },
        ]
      : [],
    logs: ['Simulated in this tab. Custom scripts are disabled.'],
  }
}

export async function simulate(
  input: Execution | null,
  signal: AbortSignal,
  report: (r: Result) => void,
) {
  const values = structuredClone((input ? input.environment : development)?.values ?? [])
  const variables = structuredClone(input?.collection.variable ?? [])
  const requests = flatten([input?.collection ?? samples[0]])
    .map((i) => i.node)
    .filter((n) => n.request)
  const ids = input ? (input.runOrder ?? requests.map((n) => n.id)) : [firstRequest.id]
  const details = input?.runDetails
  for (let iteration = 1; iteration <= (input?.iterations ?? 1); iteration++) {
    for (const id of ids) {
      const node = requests.find((n) => n.id === id)!
      const resolve = replaceVariables([...variables, ...values], input?.data?.[iteration - 1])
      const ms = 24 + Math.floor(Math.random() * 60)
      await new Promise<void>((done, reject) => {
        const cancel = () => {
          clearTimeout(timer)
          reject(signal.reason)
        }
        const timer = setTimeout(
          () => {
            signal.removeEventListener('abort', cancel)
            done()
          },
          ms + (input?.delay ?? 0),
        )
        signal.addEventListener('abort', cancel, { once: true })
        if (signal.aborted) cancel()
      })
      const result = respond(node, iteration, resolve, ms)
      if (result.code! < 400) capture(node, result, JSON.parse(result.body), values, variables)
      if (details && !retain(details.request, result)) delete result.requestDetails
      if (details && !retain(details.response, result)) {
        result.responseHidden = true
        result.body = ''
        result.headers = []
      }
      if (input?.download) {
        result.filename = 'demo-response.json'
        download(result.filename, result.body)
        result.body = ''
      }
      report(result)
      if (input?.stop && failed(result)) return { values, variables, cookies: null }
    }
  }
  return { values, variables, cookies: null }
}
