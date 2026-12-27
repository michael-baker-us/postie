import type { JsonPath, JsonSource, Condition } from '../src/model.ts'
// These functions also run inside exported scripts. Keep them free
// of dependencies so the live preview and the sandbox use identical logic.
export function readPath(value: unknown, path: JsonPath): unknown {
  return path.reduce<unknown>(
    (item, key) =>
      item !== null && typeof item === 'object' && Object.prototype.hasOwnProperty.call(item, key)
        ? (item as Record<string, unknown>)[key]
        : undefined,
    value,
  )
}
export function resolveCapture(
  body: unknown,
  source: Pick<JsonSource, 'path' | 'match'>,
): { count: number; index?: number; value?: unknown } {
  const { path, match } = source
  if (!match) return { value: readPath(body, path), count: 1 }
  const { at, conditions, mode, pick } = match
  const items = at === -1 ? [body] : readPath(body, path.slice(0, at))
  if (!Array.isArray(items) || !conditions.length) return { count: 0 }

  function test(item: unknown, condition: Condition) {
    const { op, value } = condition
    const actual = readPath(item, condition.path)
    if (op === 'exists') return actual != null
    if (op === 'missing') return actual == null
    if (actual == null || typeof actual === 'object') return false
    const text = String(actual)
    if (op === 'eq') return text === value
    if (op === 'ne') return text !== value
    if (op === 'contains') return text.includes(value)
    if (op === 'starts') return text.startsWith(value)
    if (op === 'ends') return text.endsWith(value)
    const a = Number(text),
      b = Number(value)
    if (!text.trim() || !value.trim() || !Number.isFinite(a) || !Number.isFinite(b)) return false
    if (op === 'gt') return a > b
    if (op === 'gte') return a >= b
    if (op === 'lt') return a < b
    if (op === 'lte') return a <= b
    return false
  }

  let count = 0,
    index
  items.forEach((item, i) => {
    const matches = (condition: Condition) => test(item, condition)
    if (mode === 'any' ? conditions.some(matches) : conditions.every(matches)) {
      if (!count || pick === 'last') index = i
      count++
    }
  })
  if (!count || (count > 1 && pick !== 'first' && pick !== 'last')) return { count }
  return { count, index, value: readPath(items[index!], path.slice(at + 1)) }
}
