import type { Entry, Info } from '../model'

// Ungrouped tabs keep the original string format in local storage. A group
// occupies one position, so reordering can never split its members apart.
export const colors = {
  Blue: 'var(--blue)',
  Purple: 'var(--purple)',
  Green: 'var(--green)',
  Orange: 'var(--accent)',
  Red: 'var(--red)',
  Gold: 'var(--yellow)',
  Gray: 'var(--mid)',
}
export type TabGroup = {
  id: string
  name: string
  color: keyof typeof colors
  collapsed: boolean
  tabs: string[]
}
export type TabItem = string | TabGroup
export type TabState = { pinned: TabItem[]; tabs: TabItem[]; previewIds?: string[] }
export type TabGrouping = 'custom' | 'collection' | 'folder'

export function autoGroupFor(mode: TabGrouping, parents: Entry[], pinned: boolean) {
  const owner = mode === 'collection' ? parents[0] : parents.at(-1)
  if (mode !== 'custom' && owner)
    return { id: mode + (pinned ? ':pinned:' : ':tabs:') + owner.id, owner }
}

// Derive both rows from the custom layout, including the reusable preview.
// Generated groups never become part of the saved tab list.
export function groupRequests(state: TabState, tree: Info[], mode: TabGrouping, expanded: string[]) {
  if (mode === 'custom') return state
  const requests = new Map<string, Entry[]>()
  const ownerColors = new Map<string, TabGroup['color']>()
  const counts = new Map<string, number>()
  for (const { node, parents } of tree) {
    if (node.request) requests.set(node.id, parents)
    if (!node.item || (mode === 'collection' && parents.length)) continue
    counts.set(node.name, (counts.get(node.name) ?? 0) + 1)
    ownerColors.set(node.id, palette[ownerColors.size % palette.length])
  }
  function row(items: TabItem[], pinned: boolean) {
    const result: TabItem[] = []
    const groups = new Map<string, TabGroup>()
    for (const tab of tabIds(items)) {
      const parents = requests.get(tab) ?? []
      const target = autoGroupFor(mode, parents, pinned)
      if (!target) {
        result.push(tab)
        continue
      }
      const { id, owner } = target
      let group = groups.get(id)
      if (!group) {
        const duplicate = (counts.get(owner.name) ?? 0) > 1
        group = {
          id,
          name:
            duplicate && mode === 'folder' ? parents.map((node) => node.name).join(' / ') : owner.name,
          color: ownerColors.get(owner.id) ?? palette[0],
          collapsed: !expanded.includes(id),
          tabs: [],
        }
        groups.set(id, group)
        result.push(group)
      }
      group.tabs.push(tab)
    }
    return result
  }
  return { ...state, pinned: row(state.pinned, true), tabs: row(state.tabs, false) }
}

// Pinning or adding a preview to a custom group makes it permanent.
export function retainPreviews(next: TabState, ids: string[] = []): TabState {
  const previewIds = ids.filter((id) => next.tabs.includes(id))
  return { ...next, previewIds: previewIds.length ? previewIds : undefined }
}

export function previewTab(state: TabState, id: string, previous?: string): TabState {
  const index = previous ? state.tabs.indexOf(previous) : -1
  const tabs = [...state.tabs]
  tabs[index < 0 ? tabs.length : index] = id
  return retainPreviews({ ...state, tabs }, [...(state.previewIds ?? []), id])
}

export function togglePin({ pinned, tabs }: TabState, item: TabItem): TabState {
  const ids = new Set(typeof item === 'string' ? [item] : item.tabs)
  const isPinned = tabIds(pinned).some((id) => ids.has(id))
  const source = isPinned ? pinned : tabs
  const remaining = filterTabs(source, (id) => !ids.has(id))
  // A generated group can span several custom groups. Move intact groups
  // together, and detach only the selected members of partial groups.
  const moved = source.flatMap<TabItem>((entry) => {
    if (typeof entry === 'string') return ids.has(entry) ? [entry] : []
    const selected = entry.tabs.filter((id) => ids.has(id))
    return typeof item !== 'string' && selected.length === entry.tabs.length ? [entry] : selected
  })
  return isPinned
    ? { pinned: remaining, tabs: [...moved, ...tabs] }
    : { pinned: [...pinned, ...moved], tabs: remaining }
}
export type Slot = { id: string; group?: TabGroup; header?: boolean }
export const palette = Object.keys(colors) as Array<keyof typeof colors>

export function groupDefaults(groups: TabGroup[]) {
  let number = groups.length + 1
  while (groups.some((group) => group.name === 'Group ' + number)) number++
  return {
    name: 'Group ' + number,
    color: palette.find((color) => !groups.some((group) => group.color === color)) ?? palette[0],
  }
}

export function tabIds(items: TabItem[]) {
  return items.flatMap((item) => (typeof item === 'string' ? [item] : item.tabs))
}

export function visibleTabs(items: TabItem[]) {
  const slots: Slot[] = []
  for (const item of items) {
    if (typeof item === 'string') slots.push({ id: item })
    else {
      slots.push({ id: item.id, group: item, header: true })
      if (!item.collapsed) for (const id of item.tabs) slots.push({ id, group: item })
    }
  }
  return slots
}

export function filterTabs(items: TabItem[], keep: (id: string) => boolean): TabItem[] {
  return items.flatMap<TabItem>((item) => {
    if (typeof item === 'string') return keep(item) ? [item] : []
    const tabs = item.tabs.filter(keep)
    return tabs.length ? [{ ...item, tabs }] : []
  })
}

export function openTab(state: TabState, id: string, groupId?: string): TabState {
  const row = state.pinned.some((item) =>
    typeof item === 'string' ? item === id : item.id === groupId || item.tabs.includes(id),
  )
    ? 'pinned'
    : 'tabs'
  return { ...state, [row]: openInRow(state[row], id, groupId) }
}

export function addToGroup(state: TabState, id: string, group: TabGroup): TabState {
  const keep = (tab: string) => tab !== id
  return openTab(
    { pinned: filterTabs(state.pinned, keep), tabs: filterTabs(state.tabs, keep) },
    id,
    group.id,
  )
}

function openInRow(items: TabItem[], id: string, groupId?: string): TabItem[] {
  if (items.includes(id)) return items
  const group = items.find(
    (item): item is TabGroup =>
      typeof item !== 'string' && (item.id === groupId || item.tabs.includes(id)),
  )
  if (!group) return [...items, id]
  const tabs = group.tabs.includes(id) ? group.tabs : [...group.tabs, id]
  return items.map((item) => (item === group ? { ...group, collapsed: false, tabs } : item))
}

// A new group or a detached tab goes next to its previous group.
export function replaceTab(items: TabItem[], id: string, replacement: TabItem) {
  return items.flatMap<TabItem>((item) => {
    if (typeof item === 'string') return [item === id ? replacement : item]
    if (!item.tabs.includes(id)) return [item]
    const tabs = item.tabs.filter((tab) => tab !== id)
    return tabs.length ? [{ ...item, tabs }, replacement] : [replacement]
  })
}

export function moveTab(items: TabItem[], from: Slot, target: Slot, after: boolean, join: boolean) {
  if (from === target || (from.header && from.group === target.group)) return items
  if (join && target.header && target.group?.tabs[0] === from.id) return items
  if (!join && from.group && from.group === target.group && from.group.tabs.length === 1)
    return replaceTab(items, from.id, from.id)
  const rest = from.header
    ? items.filter((item) => item !== from.group)
    : filterTabs(items, (id) => id !== from.id)
  const destination = target.group
  if (join && destination) {
    return rest.map((item) => {
      if (typeof item === 'string' || item.id !== destination.id) return item
      const tabs = [...item.tabs]
      const index = target.header ? 0 : tabs.indexOf(target.id) + Number(after)
      tabs.splice(index, 0, from.id)
      return { ...item, tabs, collapsed: false }
    })
  }
  const index = rest.findIndex((item) =>
    typeof item === 'string' ? item === target.id : item.id === destination?.id,
  )
  rest.splice(index + Number(after), 0, from.header ? from.group! : from.id)
  return rest
}
