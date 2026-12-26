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
export type Slot = { id: string; group?: TabGroup; header?: boolean }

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

export function openTab(items: TabItem[], id: string, groupId?: string): TabItem[] {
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

export function moveTab(items: TabItem[], from: Slot, target: Slot, after: boolean) {
  if (from === target || (from.header && from.group === target.group)) return items
  if (target.header && target.group?.tabs[0] === from.id) return items
  const rest = from.header
    ? items.filter((item) => item !== from.group)
    : filterTabs(items, (id) => id !== from.id)
  const destination = target.group
  if (!from.header && destination) {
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
