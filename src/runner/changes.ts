import type { Summary } from './metrics'

export type Item = {
  id: string
  name: string
  parent: string
  kind: 'Collection' | 'Folder' | 'Request'
  method?: string
  fields: Record<string, string>
}
export type HistoryRun = Summary & { version?: string; tree?: Item[] }

export type ComparableRun = HistoryRun & { tree: Item[]; number: number }

// Each version travels with its newest run only, even after a revert.
export function resolveVersions(runs: HistoryRun[]) {
  const versions = new Map<string, Item[]>()
  return runs.map((run) => {
    if (!run.version) return run
    if (run.tree) versions.set(run.version, run.tree)
    return { ...run, tree: versions.get(run.version) }
  })
}

export type Change = {
  item: Item
  before?: string
  after?: string
  fields: string[]
}

function index(items: Item[]) {
  return new Map(items.map((item) => [item.id, item]))
}

function label(item: Item, items: Map<string, Item>) {
  const path = [item.name]
  let parent = items.get(item.parent)
  while (parent && path.length <= items.size) {
    path.unshift(parent.name)
    parent = items.get(parent.parent)
  }
  return (item.method || item.kind) + '  ' + path.join(' / ')
}

// Only compare siblings present in both versions under the same parent.
// Inserting a request at the top should not flag every other one as moved.
function ranks(items: Item[], other: Map<string, Item>) {
  const counts = new Map<string, number>()
  const positions = new Map<string, number>()
  for (const item of items) {
    if (other.get(item.id)?.parent !== item.parent) continue
    const rank = (counts.get(item.parent) ?? 0) + 1
    counts.set(item.parent, rank)
    positions.set(item.id, rank)
  }
  return positions
}

export function changes(before: Item[], after: Item[]) {
  const from = index(before)
  const to = index(after)
  const oldRanks = ranks(before, to)
  const newRanks = ranks(after, from)
  const result: Change[] = []
  for (const item of after) {
    const { id, fields } = item
    const old = from.get(id)
    if (!old) {
      result.push({ item, after: label(item, to), fields: ['Added'] })
      continue
    }
    const changed = []
    if (old.name !== item.name) changed.push('Renamed')
    if (old.parent !== item.parent) changed.push('Moved')
    else if (oldRanks.get(id) !== newRanks.get(id)) changed.push('Reordered')
    if (old.method !== item.method) changed.push('Method')
    if (old.kind !== item.kind) changed.push('Type')
    for (const key of new Set([...Object.keys(old.fields), ...Object.keys(fields)])) {
      if (old.fields[key] !== fields[key]) changed.push(key)
    }
    if (changed.length)
      result.push({ item, before: label(old, from), after: label(item, to), fields: changed })
  }
  for (const item of before) {
    if (!to.has(item.id)) result.push({ item, before: label(item, from), fields: ['Removed'] })
  }
  return result
}
