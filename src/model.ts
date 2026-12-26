export type Row = {
  key: string
  value: string
  description?: string | { content: string }
  disabled?: boolean
  type?: string
  secret?: boolean
}
export type Auth = { type: string; [key: string]: any }
export type JsonPath = (string | number)[]
export type Condition = {
  path: JsonPath
  op: 'eq' | 'ne' | 'contains' | 'starts' | 'ends' | 'gt' | 'gte' | 'lt' | 'lte' | 'exists' | 'missing'
  value: string
}
export type Match = {
  at: number // Index of the array subscript to replace, or -1 for the whole response
  mode: 'all' | 'any'
  pick: 'unique' | 'first' | 'last'
  conditions: Condition[]
}
export type JsonSource = { kind: 'json'; path: JsonPath; match?: Match }
export type CaptureSource =
  | JsonSource
  | { kind: 'header'; header: string; index: number }
  | { kind: 'body' }
export type Capture = { source: CaptureSource; scope: 'environment' | 'collection'; key: string }
export type RequestBody = {
  mode: string
  raw?: string
  options?: { raw: { language: string } }
  [key: string]: any
}
export type Entry = {
  id: string
  name: string
  item?: Entry[]
  values?: Row[]
  variable?: Row[]
  captures?: Capture[]
  event?: { listen: string; script: { exec: string[] | string; type?: string } }[]
  request?: { url: string; method: string; header: Row[]; body?: RequestBody; auth?: Auth }
  auth?: Auth
  params?: Row[]
  pathVariables?: Row[]
  protocolProfileBehavior?: { disabledSystemHeaders?:Record<string,boolean>; disableBodyPruning?:boolean }
  info?: { name: string }
}
export type Workspace = {
  workspaceId: string
  workspaceName: string
  example?: boolean
  dynamicVariables: Record<string,string>
  origin: string
  collections: Entry[]
  environments: Entry[]
  revision: string
  root: string
}
export type Result = {
  id: string
  name: string
  iteration: number
  method: string
  url: string
  code?: number
  status: string
  body: string
  requestDetails?: { headers: Row[]; body: string | null }
  responseHidden?: boolean
  bodyOmitted?: boolean
  filename?: string
  headers: Row[]
  ms: number
  bytes: number
  error?: string
  skipped?: boolean
  tests: { name: string; passed: boolean; skipped?: boolean; error?: string }[]
  logs: string[]
}
export type Config = { timeout: number; redirects: boolean }
export type DetailRule = 'all' | 'failed' | 'none' | string[]
export type RunDetails = { request: DetailRule; response: DetailRule }
export type Execution = {
  cookies?: unknown
  download?: boolean
  collection: Entry
  runOrder?: string[]
  runDetails?: RunDetails
  environment?: Entry
  iterations?: number
  delay?: number
  stop?: boolean
  data?: object[]
} & Config
export type Info = { node: Entry; parents: Entry[] }
export function flatten(items: Entry[], parents: Entry[] = []): Info[] {
  return items.flatMap((node) => [{ node, parents }, ...flatten(node.item || [], [...parents, node])])
}
export function selected(node: Entry, ids: Set<string>, drafts: Record<string, Entry>): Entry {
  const entry = drafts[node.id] || node
  if (!node.item) return entry
  return {
    ...entry,
    item: node.item
      .map((child) => selected(child, ids, drafts))
      .filter((child) => (child.item ? child.item.length : ids.has(child.id))),
  }
}
export const newRequest = (name = 'Untitled Request'): Entry => ({
  id: crypto.randomUUID(),
  name,
  request: { method: 'GET', url: '', header: [] },
})
export const description = (r: Row) =>
  typeof r.description === 'string' ? r.description : r.description?.content || ''
export const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
export const displaySize = (n: number) =>
  n < 1024 ? n + ' B' : n < 1024 ** 2 ? (n / 1024).toFixed(2) + ' KB' : (n / 1024 ** 2).toFixed(2) + ' MiB'
export const failed = (r: Result) => !!r.error || r.tests.some((t) => !t.passed && !t.skipped)
export function parseUrl(url: string, old: Row[] = [], saved: Row[] = []) {
  const query = url.split('#')[0].match(/\?(.*)/)?.[1]
  const active = old.filter((r) => !r.disabled)
  // Restore metadata when a URL edit temporarily removes a query key.
  const fallback = saved.filter((r) => !r.disabled)
  function take(rows: Row[], key: string) {
    const index = rows.findIndex((r) => r.key === key)
    return index < 0 ? undefined : rows.splice(index, 1)[0]
  }
  const rows = query
    ? query.split('&').map((field) => {
        const [key, ...rest] = field.split('=')
        const original = take(fallback, key)
        return { ...(take(active, key) ?? original), key, value: rest.join('=') }
      })
    : []
  return rows.concat(old.filter((r) => r.disabled))
}
export function urlWithParams(url: string, params: Row[]) {
  const [path, ...hash] = url.split('#')
  const query = params
    .filter((r) => !r.disabled && (r.key || r.value))
    .map((r) => r.key + '=' + r.value)
    .join('&')
  return path.split('?')[0] + (query ? '?' + query : '') + (hash.length ? '#' + hash.join('#') : '')
}
export function download(name: string, content: string | Blob) {
  const a = document.createElement('a')
  const blob = typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
async function post(action: string, data: unknown, signal?: AbortSignal) {
  const response = await fetch('/api/' + action, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Postie': 'local' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw Error((await response.json()).error || response.statusText)
  return response
}
export async function api(action: string, data: unknown = {}) {
  return (await post(action, data)).json()
}
export async function run(
  input: Execution | null,
  signal: AbortSignal,
  report: (r: Result) => void,
): Promise<{ values: Row[]; variables: Row[]; cookies: unknown }> {
  const response = await post(input ? 'run' : 'example', input, signal)
  const prefix = Number(response.headers.get('X-Postie-Metadata-Length'))
  if (input?.download && prefix) {
    // Slice the browser-managed Blob so only metadata enters the JS heap as text.
    const data = await response.blob()
    const { result, done } = JSON.parse(await data.slice(0, prefix).text())
    const file = data.slice(prefix, data.size, 'application/octet-stream')
    if (file.size !== result.bytes) throw Error('Incomplete response download')
    signal.throwIfAborted()
    download(result.filename, file)
    report(result)
    return done
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) throw Error('Request ended unexpectedly')
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      const message = JSON.parse(line)
      if (message.error) throw Error(message.error)
      if (message.result) report(message.result)
      if (message.done) return message.done
    }
  }
}
