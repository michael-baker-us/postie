const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const verbs = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace', 'query']

export function pointer(doc, ref) {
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

export function resolve(doc, value) {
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
export function* paths(doc) {
  for (const [path, raw] of Object.entries(doc.paths)) {
    if (!path.startsWith('/')) continue
    const group = resolve(doc, raw)
    const standard = verbs
      .filter((method) => Object.hasOwn(group, method))
      .map((method) => [method.toUpperCase(), group[method]])
    const extra = Object.entries(object(group.additionalOperations)).filter(
      ([method]) => /^[A-Za-z][A-Za-z0-9-]*$/.test(method) && !verbs.includes(method.toLowerCase()),
    )
    for (const [method, op] of [...standard, ...extra]) {
      if (!op || typeof op !== 'object' || Array.isArray(op)) continue
      yield { path, id: method + ' ' + path, method, op, group }
    }
  }
}
