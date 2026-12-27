import { flatten, type Entry, type RunDetails } from '../model.ts'

export type Layout = (string | { folder: string; items: Layout })[]
export type Plan = {
  collectionId: string
  folderId: string
  envId: string
  iterations: number
  delay: number
  stop: boolean
  fileName: string
  selected: string[]
  layout: Layout
  details: RunDetails
}
export type Profile = Plan & { name: string; id: string }

export function layoutOf(nodes: Entry[]): Layout {
  return nodes.map((node) => (node.item ? { folder: node.id, items: layoutOf(node.item) } : node.id))
}

// Resolve IDs against today's collection. Never restore a copy of a request or
// automatically include new endpoints in a saved run.
export function restoreLayout(root: Entry, layout: Layout) {
  const original = root.item ?? []
  if (JSON.stringify(layoutOf(original)) === JSON.stringify(layout)) return
  const nodes = new Map(flatten(original).map(({ node }) => [node.id, node]))
  const folders = new Map<string, Entry[]>()
  function restore(items: Layout): Entry[] {
    return items.flatMap((item): Entry[] => {
      const id = typeof item === 'string' ? item : item.folder
      const node = nodes.get(id)
      if (!node) return typeof item === 'string' ? [] : restore(item.items)
      nodes.delete(id)
      if (!node.item) return [node]
      const children = typeof item === 'string' ? [] : restore(item.items)
      folders.set(id, children)
      return [{ ...node, item: children }]
    })
  }
  const item = restore(layout)
  folders.set(root.id, item)
  function appendNew(parent: Entry) {
    for (const child of parent.item ?? []) {
      if (nodes.has(child.id)) {
        const added = child.item ? { ...child, item: [] as Entry[] } : child
        folders.get(parent.id)!.push(added)
        if (added.item) folders.set(child.id, added.item)
      }
      appendNew(child)
    }
  }
  appendNew(root)
  return { ...root, item }
}

export function runRequests(source?: Entry) {
  return flatten(source?.item ?? []).filter(({ node }) => node.request)
}
