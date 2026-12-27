import { createHash } from 'node:crypto'
import { collectionTree } from './collectionTree.js'

// YAML key order is cosmetic. Array order matters for requests, rows and scripts.
function fingerprint(value) {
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

export function collectionVersion(source) {
  const tree = collectionTree(source, fingerprint)
  return { version: fingerprint(tree), tree }
}
