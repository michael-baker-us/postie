import { useMemo } from 'react'
import type { Session } from '../app/session'
import type { Entry, Info } from '../model'
import { read, useLocal, useStoredState } from '../preferences'
import type { TabBehavior } from '../workspace/SidebarControls'
import type { SidebarState } from '../workspace/useSidebar'
import {
  autoGroupFor,
  filterTabs,
  groupRequests,
  openTab,
  previewRequest,
  retainPreview,
  tabIds,
  togglePin,
  type TabGroup,
  type TabGrouping,
  type TabItem,
  type TabState,
} from './tabGroups'

export function useTabs(
  pref: (key: string) => string,
  session: Session | undefined,
  drafts: Record<string, Entry>,
  groupList: Info[],
  items: Info[],
  navigation: SidebarState,
  close: () => void,
) {
  const { collectionView, filteringCollections, reveal } = navigation
  const ids = items.map((i) => i.node.id)
  const defaults = ['list-products', 'create-product', 'list-orders'].filter((id) => ids.includes(id))
  // The old previewTabs flag was saved as false even when the user never touched it.
  const [tabMode, setTabMode] = useLocal<'preview' | 'keep'>('collectionTabMode', 'preview')
  const keepTabsOpen = tabMode === 'keep'
  const [tabState, setTabState] = useStoredState<TabState>(pref('tabs'), () => {
    const saved = session?.tabs ?? read<TabState | TabItem[]>(pref('tabs'), defaults)
    // Older sessions stored the tab list directly.
    const state: TabState = Array.isArray(saved) ? { pinned: [], tabs: saved } : saved
    const available = (id: string) => ids.includes(id) || !!drafts[id]
    const pinned = filterTabs(state.pinned, available)
    const pinnedIds = new Set(tabIds(pinned))
    const tabs = filterTabs(state.tabs, (id) => available(id) && !pinnedIds.has(id))
    return retainPreview({ pinned, tabs }, keepTabsOpen ? undefined : state.previewId)
  })
  const [grouping, setGrouping] = useLocal<TabGrouping>(pref('tabGrouping'), 'custom')
  const [expandedGroups, setExpandedGroups] = useLocal<string[]>(pref('expandedTabGroups'), [])
  function changeGrouping(mode: TabGrouping) {
    // Each automatic view starts folded. Custom groups keep their own state.
    setExpandedGroups([])
    setGrouping(mode)
  }
  const shownTabs = useMemo(
    () => groupRequests(tabState, groupList, grouping, expandedGroups),
    [tabState, groupList, grouping, expandedGroups],
  )
  const [active, activate] = useStoredState(
    pref('active'),
    () => session?.active ?? read(pref('active'), defaults[0] || ''),
  )
  const tabNodes = tabIds([...shownTabs.pinned, ...shownTabs.tabs])
    .map((id) => drafts[id] || items.find((i) => i.node.id === id)?.node)
    .filter(Boolean) as Entry[]
  function keepOpen(id: string) {
    if (tabState.previewId === id)
      setTabState((old) => (old.previewId === id ? { ...old, previewId: undefined } : old))
  }
  function pinTab(item: TabItem) {
    // Automatic groups have separate IDs in the pinned and regular rows.
    // Keep the group's expansion when moving it, or the destination's when merging.
    if (grouping !== 'custom' && typeof item !== 'string') {
      const pinning = shownTabs.tabs.includes(item)
      const row = pinning ? shownTabs.pinned : shownTabs.tabs
      const parents = groupList.find(({ node }) => node.id === item.tabs[0])?.parents
      const target = parents && autoGroupFor(grouping, parents, pinning)
      if (target) {
        const merging = row.some((group) => typeof group !== 'string' && group.id === target.id)
        setExpandedGroups((old) => {
          const next = old.filter((key) => key !== item.id && (merging || key !== target.id))
          return merging || item.collapsed ? next : [...next, target.id]
        })
      }
    }
    setTabState((old) => retainPreview(togglePin(old, item), old.previewId))
  }
  const tabBehavior: TabBehavior = {
    keepTabsOpen,
    toggle() {
      if (tabState.previewId) keepOpen(tabState.previewId)
      setTabMode(keepTabsOpen ? 'preview' : 'keep')
    },
    keep: keepOpen,
  }
  function open(id: string, options: { path?: Entry[]; groupId?: string; browse?: boolean } = {}) {
    const found = items.find((i) => i.node.id === id)
    if (navigation.section === 'Runner' || navigation.section === 'Specs')
      navigation.setSection(found?.node.values ? 'Environments' : 'Collections')
    const preview = options.browse && !keepTabsOpen && found?.node.request && !drafts[id]
    activate(id)
    const path = options.path ?? (found?.node.request ? found.parents : [])
    if (grouping !== 'custom' && path.length && path.at(-1)?.id !== id) {
      const target = autoGroupFor(grouping, path, tabIds(tabState.pinned).includes(id))
      if (target && !expandedGroups.includes(target.id))
        setExpandedGroups([...expandedGroups, target.id])
    }
    // Selecting an existing tab in an automatic view leaves its custom group folded.
    if (grouping === 'custom' || !tabNodes.some((node) => node.id === id))
      setTabState((old) => (preview ? previewRequest(old, id) : openTab(old, id, options.groupId)))
    if (options.path || (collectionView === 'manual' && !filteringCollections))
      reveal(options.path ?? found?.parents ?? [])
    close()
  }

  const auto =
    grouping === 'custom'
      ? undefined
      : {
          restore: () => changeGrouping('custom'),
          toggle: (group: TabGroup) =>
            setExpandedGroups((old) =>
              group.collapsed ? [...old, group.id] : old.filter((key) => key !== group.id),
            ),
        }
  function updateTabs(next: TabState) {
    setTabState(retainPreview(next, tabState.previewId))
  }
  return {
    ids,
    active,
    activate,
    tabState,
    setTabState,
    shownTabs,
    tabNodes,
    tabBehavior,
    grouping,
    changeGrouping,
    open,
    keepOpen,
    pinTab,
    auto,
    updateTabs,
  }
}
