import type { Entry } from '../src/model'
import type { Item } from '../src/runner/changes'

export function collectionTree(source: Entry, fingerprint: (value: unknown) => string): Item[]
