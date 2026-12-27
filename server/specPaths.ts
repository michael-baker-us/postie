import type { Node } from '../src/specs/openapi.ts'
const object = (v: unknown): Node => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const verbs = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace', 'query']

export function pointer(doc: Node, ref: string): unknown {
  if (!ref.startsWith('#/')) return
  let target = doc
  try {
    for (const part of decodeURIComponent(ref.slice(2)).split('/')) {
      const key = part.replaceAll('~1', '/').replaceAll('~0', '~')
      if (!target || !Object.hasOwn(target, key)) return
      target = target[key]
    }
    return target
  } catch {
    return
  }
}

export function resolve(doc: Node, value: unknown): Node {
  let node = object(value)
  const seen = new Set()
  while (typeof node.$ref === 'string') {
    const { $ref, ...overrides } = node
    if (seen.has($ref) || seen.size >= 32) return overrides
    seen.add($ref)
    node = { ...object(pointer(doc, $ref)), ...overrides }
  }
  return node
}

// Share the operation identity between the search index and the viewer.
export function* paths(
  doc: Node,
  events?: Node,
): Generator<{ path: string; id: string; method: string; op: Node; group: Node }> {
  for (const [path, raw] of Object.entries(object(events ?? doc.paths))) {
    if (events ? path.startsWith('x-') : !path.startsWith('/')) continue
    const group = resolve(doc, raw)
    const standard = Object.keys(group)
      .filter((method) => verbs.includes(method))
      .map((method) => [method.toUpperCase(), group[method]] as const)
    const extra = Object.entries(object(group.additionalOperations)).filter(
      ([method]) => /^[A-Za-z][A-Za-z0-9-]*$/.test(method) && !verbs.includes(method.toLowerCase()),
    )
    for (const [method, op] of [...standard, ...extra]) {
      if (!op || typeof op !== 'object' || Array.isArray(op)) continue
      yield { path, id: method + ' ' + path, method, op, group }
    }
  }
}
