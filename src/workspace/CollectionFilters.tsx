import { AppWindow, Circle, Layers, PanelTopDashed, Pin, X } from 'lucide-react'
import type { Entry } from '../model'
import { tabIds, type TabState } from '../tabs/tabGroups'

export const statusOptions = [
  { name: 'Open', Icon: AppWindow },
  { name: 'Pinned', Icon: Pin },
  { name: 'Unsaved', Icon: Circle },
  { name: 'Grouped', Icon: Layers },
  { name: 'Preview', Icon: PanelTopDashed },
] as const
export type TabStatus = (typeof statusOptions)[number]['name']

export function tabStatuses(tabs: TabState, unsaved: ReadonlySet<string>) {
  const items = [...tabs.pinned, ...tabs.tabs]
  return {
    Open: new Set(tabIds(items)),
    Pinned: new Set(tabIds(tabs.pinned)),
    Unsaved: unsaved,
    Grouped: new Set(items.flatMap((item) => (typeof item === 'string' ? [] : item.tabs))),
    Preview: new Set(tabs.previewId ? [tabs.previewId] : []),
  }
}

// A matching folder name scopes the text search to its whole subtree. Each
// item still has to satisfy the status filters, even if its parent matches.
export function filterTree(
  roots: Entry[],
  query: string,
  selected: TabStatus[],
  statuses: ReturnType<typeof tabStatuses>,
) {
  const visible = new Set<string>()
  const counts = { Open: 0, Pinned: 0, Unsaved: 0, Grouped: 0, Preview: 0 }
  function visit(nodes: Entry[], parentMatch: boolean) {
    const before = visible.size
    for (const node of nodes) {
      const textMatch =
        parentMatch ||
        node.name.toLowerCase().includes(query) ||
        !!node.request?.url?.toLowerCase().includes(query)
      const hasChildren = node.item && visit(node.item, textMatch)
      const matches = textMatch && selected.every((name) => statuses[name].has(node.id))
      if (matches) {
        for (const { name } of statusOptions) if (statuses[name].has(node.id)) counts[name]++
      }
      if (matches || hasChildren) visible.add(node.id)
    }
    return visible.size > before
  }
  visit(roots, !query)
  return { visible, counts }
}

export function CollectionFilters({
  expanded,
  selected,
  change,
  counts,
}: {
  expanded: boolean
  selected: TabStatus[]
  change: (next: TabStatus[]) => void
  counts: Record<TabStatus, number>
}) {
  function remove(name: TabStatus) {
    change(selected.filter((value) => value !== name))
  }
  return (
    <div id="collection-filters">
      {expanded ? (
        <div className="statusOptions" role="group" aria-label="Tab status">
          <div>
            <strong>Match all selected</strong>
            <button disabled={!selected.length} onClick={() => change([])}>
              Clear
            </button>
          </div>
          {statusOptions.map(({ name, Icon }) => {
            const checked = selected.includes(name)
            return (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={checked}
                  aria-label={name}
                  onChange={() => (checked ? remove(name) : change([...selected, name]))}
                />
                <Icon size={14} className={name === 'Unsaved' ? 'draftDot' : undefined} />
                {name}
                <small>{counts[name]}</small>
              </label>
            )
          })}
        </div>
      ) : (
        selected.length > 0 && (
          <div className="activeFilters">
            {selected.map((name) => (
              <button
                key={name}
                data-tip=""
                aria-label={'Remove ' + name + ' filter'}
                onClick={() => remove(name)}
              >
                {name} <X size={12} />
              </button>
            ))}
          </div>
        )
      )}
    </div>
  )
}
