import { paths, pointer, resolve } from '../../server/specPaths.js'
export { resolve }
// OpenAPI schemas and extensions have arbitrary keys. Narrow document values at
// the boundary before passing them to the UI or the request builder.
export type Node = Record<string, any>
export const object = (v: unknown): Node => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
export const array = (v: unknown): any[] => (Array.isArray(v) ? v : [])
export const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
export const entries = (v: unknown) => Object.entries(object(v))
export function serverURL(server: Node, values: Record<string, string> = {}) {
  return text(server?.url).replace(/(?<!\{)\{([^{}]+)\}(?!\})/g, (_, key) =>
    String(
      (Object.hasOwn(values, key) ? values[key] : server.variables?.[key]?.default) ?? '{{' + key + '}}',
    ),
  )
}
function serverURLs(servers: unknown) {
  return array(servers)
    .map((s) => serverURL(s))
    .filter(Boolean)
}
function baseURLs(doc: Node) {
  if (doc.swagger && text(doc.host)) {
    const schemes = array(doc.schemes).filter((s) => s === 'http' || s === 'https')
    return (schemes.length ? schemes : ['https']).map((s) => s + '://' + doc.host + text(doc.basePath))
  }
  const urls = serverURLs(doc.servers)
  return urls.length ? urls : [text(doc.basePath) || '/']
}
export type Operation = {
  id: string
  method: string
  path: string
  tags: string[]
  summary: string
  description: string
  deprecated: boolean
  operationId: string
  parameters: Node[]
  content: Node
  required: boolean
  bodyDescription?: string
  responses: Node
  security: Node[]
  servers: string[]
  serverDefinitions: Node[]
  externalDocs: Node
  callbacks: Node
}

function requestContent(doc: Node, op: Node, parameters: Node[]) {
  const body = resolve(doc, op.requestBody)
  if (!doc.swagger)
    return {
      content: object(body.content),
      required: !!body.required,
      bodyDescription: text(body.description),
    }
  const param = parameters.find((p) => p.in === 'body')
  const form = parameters.filter((p) => p.in === 'formData')
  if (!param && !form.length) return { content: {}, required: false }
  const schema = param?.schema ?? {
    type: 'object',
    properties: Object.fromEntries(form.map((p) => [p.name, p])),
    required: form.filter((p) => p.required).map((p) => p.name),
  }
  const types = array(op.consumes ?? doc.consumes).filter((t) => text(t))
  if (!types.length) types.push(param ? 'application/json' : 'application/x-www-form-urlencoded')
  return {
    content: Object.fromEntries(types.map((t) => [t, { schema }])),
    required: !!param?.required || form.some((p) => p.required),
    bodyDescription: text(param?.description),
  }
}

function responses(doc: Node, op: Node) {
  return Object.fromEntries(
    entries(op.responses)
      .filter(([key]) => !key.startsWith('x-'))
      .map(([code, value]) => {
        const response = resolve(doc, value)
        if (!doc.swagger || !response.schema) return [code, response]
        const types = array(op.produces ?? doc.produces).filter((t) => text(t))
        const content = Object.fromEntries(
          (types.length ? types : ['application/json']).map((t) => [
            t,
            { schema: response.schema, example: response.examples?.[t] },
          ]),
        )
        return [code, { ...response, content }]
      }),
  )
}
export function operationsFor(doc: Node, events?: Node) {
  const operations: Operation[] = []
  for (const { path, method, op, group, id } of paths(doc, events)) {
    const params = new Map<string, Node>()
    for (const value of [...array(group.parameters), ...array(op.parameters)]) {
      const p = resolve(doc, value)
      if (text(p.name) && text(p.in)) params.set(p.in + ' ' + p.name, p)
    }
    const all = [...params.values()]
    const tags = array(op.tags).map(text).filter(Boolean)
    operations.push({
      id,
      method,
      path,
      tags: tags.length ? tags : ['Untagged'],
      summary: text(op.summary) || text(op.operationId) || id,
      operationId: text(op.operationId),
      description: text(op.description),
      deprecated: !!op.deprecated,
      parameters: all.filter((p) => ['path', 'query', 'header', 'cookie'].includes(p.in)),
      ...requestContent(doc, op, all),
      responses: responses(doc, op),
      security: array(op.security ?? doc.security).map(object),
      serverDefinitions: array(op.servers ?? group.servers),
      externalDocs: object(op.externalDocs),
      callbacks: object(op.callbacks),
      servers: serverURLs(op.servers ?? group.servers),
    })
  }
  return operations
}

export function inspect(doc: Node) {
  const unresolved = new Set<string>()
  const stack = [doc]
  while (stack.length) {
    const node = stack.pop()!
    if (typeof node.$ref === 'string' && pointer(doc, node.$ref) === undefined) unresolved.add(node.$ref)
    for (const child of Object.values(node)) if (child && typeof child === 'object') stack.push(child)
  }
  return {
    operations: operationsFor(doc),
    webhooks: operationsFor(doc, object(doc.webhooks)),
    unresolved: [...unresolved],
    servers: baseURLs(doc),
    schemas: object(doc.components?.schemas ?? doc.definitions),
  }
}

export function example(doc: Node, media: Node, response = false): unknown {
  if (media.example !== undefined) return media.example
  for (const [, ref] of entries(media.examples)) {
    const e = resolve(doc, ref)
    if (e.value !== undefined) return e.value
  }
  // Bound both recursion and branching for recursive definitions and allOf graphs.
  let budget = 250
  function sample(value: unknown, depth = 0): unknown {
    if (depth > 8 || --budget < 0) return undefined
    const s = resolve(doc, value)
    if (response ? s.writeOnly : s.readOnly) return undefined
    for (const v of [s.example, array(s.examples)[0], s.default, s.const, array(s.enum)[0]])
      if (v !== undefined) return v
    const variant = array(s.oneOf)[0] ?? array(s.anyOf)[0]
    if (variant) return sample(variant, depth + 1)
    if (s.type === 'array' || s.items) {
      const item = sample(s.items, depth + 1)
      return item === undefined ? [] : [item]
    }
    if (s.properties || s.allOf || s.type === 'object') {
      const pairs: [string, unknown][] = []
      for (const part of array(s.allOf)) {
        if (budget <= 0) break
        pairs.push(...entries(sample(part, depth + 1)))
      }
      for (const [key, property] of entries(s.properties)) {
        if (budget <= 0) break
        const val = sample(property, depth + 1)
        if (val !== undefined) pairs.push([key, val])
      }
      return Object.fromEntries(pairs)
    }
    switch (array(s.type).find((t) => t !== 'null') ?? s.type) {
      case 'integer':
      case 'number':
        return s.minimum ?? 0
      case 'boolean':
        return false
      case 'string':
        return s.format === 'binary'
          ? ''
          : s.format === 'date'
            ? '2026-01-01'
            : s.format === 'email'
              ? 'user@example.com'
              : 'string'
      default:
        return undefined
    }
  }
  return sample(media.schema)
}
