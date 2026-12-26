import type { JsonSource, JsonPath } from '../src/model'
export function readPath(value: unknown, path: JsonPath): unknown
export function resolveCapture(
  body: unknown,
  source: JsonSource,
): {
  count: number
  index?: number
  value?: unknown
}
