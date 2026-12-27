import type { Row } from '../src/model.ts'
import generators from 'postman-collection/lib/superstring/dynamic-variables.js'

// Use the installed SDK's catalog. Send metadata only, never generated values.
export const dynamicVariables = Object.fromEntries([
  ['$uuid', 'A random UUID (alias of $guid)'],
  ...Object.entries(generators).map(([name, { description }]) => [name, description]),
])

export function globals(origin = ''): Row[] {
  // Let the runtime resolve the nested token separately on each use and iteration.
  return [
    { key: 'postieOrigin', value: origin },
    { key: '$uuid', value: '{{$guid}}' },
  ]
}
