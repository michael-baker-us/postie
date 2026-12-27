import type { Entry } from '../src/model.ts'
import { createHash } from 'node:crypto'
import { collectionTree } from './collectionTree.ts'

// YAML key order is cosmetic. Array order matters for requests, rows and scripts.
function fingerprint(value: unknown) {
  const json = JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  )
  return createHash('sha256').update(json).digest('base64url')
}

export function collectionVersion(source: Entry) {
  const tree = collectionTree(source, fingerprint)
  return { version: fingerprint(tree), tree }
}
