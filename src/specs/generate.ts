import { urlWithParams, type Auth, type Entry, type Row, type RequestBody } from '../model'
import { formats } from '../editor/contentType'
import { example, entries, object, resolve, text, type Node, type Operation } from './openapi'

export const preferredType = (content: Node) =>
  Object.hasOwn(content, 'application/json') ? 'application/json' : (Object.keys(content)[0] ?? '')
const display = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
export function paramValue(doc: Node, p: Node) {
  const schema = resolve(doc, p.schema ?? p)
  const value = example(doc, { example: p.example ?? p['x-example'], examples: p.examples, schema })
  if (
    value === undefined ||
    (value === 'string' && !schema.default && !schema.example && !schema.enum && !p.example)
  )
    return ''
  return Array.isArray(value) ? value.join(',') : display(value)
}
function auth(doc: Node, op: Operation): Auth {
  if (!op.security.length) return { type: 'noauth' }
  const schemes = object(doc.components?.securitySchemes ?? doc.securityDefinitions)
  for (const option of op.security) {
    const name = Object.keys(option)[0]
    if (!name) return { type: 'noauth' }
    const scheme = resolve(doc, schemes[name])
    const type = text(scheme.scheme || scheme.type).toLowerCase()
    if (type === 'bearer' || type === 'oauth2')
      return { type: 'bearer', bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }] }
    if (type === 'basic')
      return {
        type: 'basic',
        basic: ['username', 'password'].map((key) => ({
          key,
          value: '{{' + key + '}}',
          type: 'string',
        })),
      }
    if (type === 'apikey' && ['header', 'query'].includes(scheme.in) && text(scheme.name))
      return {
        type: 'apikey',
        apikey: [
          { key: 'key', value: scheme.name },
          { key: 'value', value: '{{apiKey}}' },
          { key: 'in', value: scheme.in },
        ],
      }
  }
  return { type: 'noauth' }
}

function bodyFor(doc: Node, content: Node, type: string, headers: Row[]): RequestBody | undefined {
  if (!type) return
  const media = object(content[type])
  const value = example(doc, media)
  if (type === 'application/x-www-form-urlencoded' || type === 'multipart/form-data') {
    const mode = type === 'multipart/form-data' ? 'formdata' : 'urlencoded'
    const schema = resolve(doc, media.schema)
    const rows = new Map(entries(value))
    for (const [name] of entries(schema.properties))
      if (!rows.has(name) && !resolve(doc, schema.properties[name]).readOnly) rows.set(name, '')
    return { mode, [mode]: [...rows].map(([key, v]) => ({ key, value: display(v), type: 'text' })) }
  }
  const language = type.includes('json')
    ? 'json'
    : type.includes('xml')
      ? 'xml'
      : (Object.keys(formats).find((key) => formats[key] === type) ?? 'text')
  if (type !== formats[language]) headers.push({ key: 'Content-Type', value: type })
  const raw =
    value === undefined ? '' : language === 'json' ? JSON.stringify(value, null, 2) : display(value)
  return { mode: 'raw', raw, options: { raw: { language } } }
}

export function serverBase(server: string) {
  const url = server.replace(/\/+$/, '')
  if (/^(https?:\/\/|\{\{)/i.test(url)) return url
  if (url.startsWith('//')) return 'https:' + url
  return '{{baseUrl}}' + (url && !url.startsWith('/') ? '/' : '') + url
}
export function makeRequest(
  doc: Node,
  op: Operation,
  server: string,
  type = preferredType(op.content),
): Entry {
  const params: Row[] = [],
    header: Row[] = [],
    pathVariables: Row[] = []
  for (const p of op.parameters) {
    const row: Row = { key: p.name, value: paramValue(doc, p), description: text(p.description) }
    if (p.in === 'path') pathVariables.push(row)
    else if (p.in === 'header' || p.in === 'query') {
      if (!p.required) row.disabled = true
      const rows = p.in === 'header' ? header : params
      rows.push(row)
    }
  }
  const path = op.path.replace(/\{([^{}]+)\}/g, (_, key) => {
    if (!pathVariables.some((v) => v.key === key)) pathVariables.push({ key, value: '' })
    return ':' + key
  })
  const body = bodyFor(doc, op.content, type, header)
  return {
    id: crypto.randomUUID(),
    name: op.summary,
    description: op.description,
    request: {
      method: op.method,
      url: urlWithParams(serverBase(op.servers[0] ?? server) + path, params),
      header,
      auth: auth(doc, op),
      ...(body && { body }),
    },
    params,
    pathVariables,
  }
}

export function makeCollection(doc: Node, operations: Operation[], server: string): Entry {
  const name = text(doc.info.title)
  const key = (name.replace(/[^a-zA-Z0-9]/g, '') || 'api') + 'BaseUrl'
  const base = serverBase(server)
  const variable = base.startsWith('{{') ? [] : [{ key, value: base }]
  const root: Entry = {
    id: crypto.randomUUID(),
    name,
    description: text(doc.info.description),
    variable,
    item: [],
  }
  const folders = new Map<string, Entry>()
  for (const op of operations) {
    const tag = op.tags[0]
    let dest = root
    if (tag !== 'Untagged') {
      if (!folders.has(tag)) {
        const folder = { id: crypto.randomUUID(), name: tag, item: [] }
        folders.set(tag, folder)
        root.item!.push(folder)
      }
      dest = folders.get(tag)!
    }
    dest.item!.push(makeRequest(doc, op, variable.length ? '{{' + key + '}}' : base))
  }
  return root
}
