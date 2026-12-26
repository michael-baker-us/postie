import type { CaptureSource, Condition, JsonPath, JsonSource } from '../model'

export function pathName(path: JsonPath, wildcard?: number) {
  return path
    .map((part, i) =>
      i === wildcard
        ? '[*]'
        : typeof part === 'number'
          ? '[' + part + ']'
          : /^[a-zA-Z_$][\w$]*$/.test(part)
            ? (i ? '.' : '') + part
            : '[' + JSON.stringify(part) + ']',
    )
    .join('')
}

export function sourceName(source: CaptureSource) {
  if (source.kind === 'header') return source.header + (source.index ? ' [' + source.index + ']' : '')
  if (source.kind === 'body') return 'Response body'
  return pathName(source.path, source.match?.at) || 'JSON body'
}

export const operators: Record<Condition['op'], string> = {
  eq: 'equals',
  ne: 'does not equal',
  contains: 'contains',
  starts: 'starts with',
  ends: 'ends with',
  gt: 'greater than',
  gte: 'at least',
  lt: 'less than',
  lte: 'at most',
  exists: 'exists',
  missing: 'is missing',
}
export const needsValue = (op: Condition['op']) => op !== 'exists' && op !== 'missing'
export const numeric = (op: Condition['op']) => ['gt', 'gte', 'lt', 'lte'].includes(op)
export function describeConditions(source: CaptureSource) {
  if (source.kind !== 'json' || !source.match) return ''
  return source.match.conditions
    .map((c) =>
      [pathName(c.path) || 'Value', operators[c.op], needsValue(c.op) ? c.value : ''].join(' ').trim(),
    )
    .join(source.match.mode === 'all' ? ' and ' : ' or ')
}

export type Field = { source: JsonSource; value: unknown; line: number }
// Pretty JSON gives each field a line, plus a closing line per nonempty container.
export function* fields(value: unknown, path: JsonPath = [], cursor = { line: 1 }): Generator<Field> {
  const line = cursor.line++
  if (value == null) return
  yield { source: { kind: 'json', path }, value, line }
  if (typeof value !== 'object') return
  let empty = true
  for (const key in value) {
    if (!Object.hasOwn(value, key)) continue
    empty = false
    yield* fields(
      (value as Record<string, unknown>)[key],
      [...path, Array.isArray(value) ? Number(key) : key],
      cursor,
    )
  }
  if (!empty) cursor.line++
}

export function serialize(value: unknown) {
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}
