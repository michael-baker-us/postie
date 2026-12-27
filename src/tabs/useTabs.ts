import { useCallback, useMemo, useState } from 'react'
import type { Session } from '../app/session'
import type { Entry, Info } from '../model'
import { read, useLocal, useStoredState } from '../preferences'
import type { TabBehavior } from '../workspace/SidebarControls'
import { useToolTabs, type ToolTab } from './toolTabs'
import { combineTabs, openIds, railTabs, type EditorRail } from './railTabs'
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
  root: string,
) {
  const { collectionView, filteringCollections, reveal, tabSection, shareTabs } = navigation
  const rail = tabSection
  const { tools, putTool, removeTools } = useToolTabs(pref, root, session?.tools)
  const showCollections = shareTabs || rail === 'Collections'
  const [historyEntries, setHistoryEntries] = useState<Record<string, Entry>>(
    session?.historyEntries ?? {},
  )
  const byId = useMemo(() => new Map(items.map((item) => [item.node.id, item])), [items])
  const owner = useCallback(
    (id: string): EditorRail => {
      if (Object.hasOwn(tools, id)) return tools[id].kind
      if (Object.hasOwn(historyEntries, id)) return 'History'
      return byId.get(id)?.node.values ? 'Environments' : 'Collections'
    },
    [historyEntries, byId, tools],
  )
  const ids = useMemo(() => [...byId.keys()], [byId])
  const defaults = ['list-products', 'create-product', 'list-orders'].filter((id) => byId.has(id))
  // The old previewTabs flag was saved as false even when the user never touched it.
  const [tabMode, setTabMode] = useLocal<'preview' | 'keep'>('collectionTabMode', 'preview')
  const keepTabsOpen = tabMode === 'keep'
  const [tabState, setTabState] = useStoredState<TabState>(pref('tabs'), () => {
    const saved = session?.tabs ?? read<TabState | TabItem[]>(pref('tabs'), defaults)
    // Older sessions stored the tab list directly.
    const state: TabState = Array.isArray(saved) ? { pinned: [], tabs: saved } : saved
    const available = (id: string) =>
      byId.has(id) || Object.hasOwn(tools, id) || !!drafts[id] || Object.hasOwn(historyEntries, id)
    const pinned = filterTabs(state.pinned, available)
    const pinnedIds = new Set(tabIds(pinned))
    const tabs = filterTabs(state.tabs, (id) => available(id) && !pinnedIds.has(id))
    const restored = new Set([...pinnedIds, ...tabIds(tabs)])
    for (const id of Object.keys(tools)) if (!restored.has(id)) tabs.push(id)
    return retainPreview({ pinned, tabs }, keepTabsOpen ? undefined : state.previewId)
  })
  const [collectionGrouping, setGrouping] = useLocal<TabGrouping>(pref('tabGrouping'), 'custom')
  const grouping = showCollections ? collectionGrouping : 'custom'
  const [expandedGroups, setExpandedGroups] = useLocal<string[]>(pref('expandedTabGroups'), [])
  function changeGrouping(mode: TabGrouping) {
    // Each automatic view starts folded. Custom groups keep their own state.
    setExpandedGroups([])
    setGrouping(mode)
  }
  const rails = useMemo(() => railTabs(tabState, owner), [tabState, owner])
  const scoped = shareTabs ? tabState : rails[rail]
  const groupingSource = shareTabs ? tabState : rails.Collections
  const grouped = useMemo(
    () => groupRequests(groupingSource, groupList, collectionGrouping, expandedGroups),
    [groupingSource, groupList, collectionGrouping, expandedGroups],
  )
  const shownTabs = showCollections ? grouped : scoped
  const [activeCollection, setCollection] = useStoredState(
    pref('active'),
    () => session?.active ?? read(pref('active'), defaults[0] || ''),
  )
  const [activeEnvironment, setEnvironment] = useLocal(pref('activeEnvironment'), activeCollection)
  const [activeHistory, setHistory] = useState(session?.activeHistory ?? '')
  const [activeRunner, setRunner] = useLocal(pref('activeRunner'), '')
  const [activeSpec, setSpec] = useLocal(pref('activeSpec'), '')
  const selected = {
    Runner: activeRunner,
    Specs: activeSpec,
    Collections: activeCollection,
    Environments: activeEnvironment,
    History: activeHistory,
  }
  function activate(id: string, target: EditorRail = owner(id)) {
    const setters = {
      Runner: setRunner,
      Specs: setSpec,
      Collections: setCollection,
      Environments: setEnvironment,
      History: setHistory,
    }
    setters[target](id)
    if (shareTabs && id) navigation.selectTabSection(target)
  }
  const tabNodes = openIds(shownTabs)
    .map(
      (id) =>
        tools[id] ||
        drafts[id] ||
        (historyEntries[id] ? { ...historyEntries[id], id } : byId.get(id)?.node),
    )
    .filter(Boolean) as Entry[]
  const preferred = selected[rail]
  const active = tabNodes.find((node) => node.id === preferred)?.id ?? tabNodes[0]?.id ?? ''
  const counts = {
    Collections: openIds(rails.Collections).length,
    Environments: openIds(rails.Environments).length,
    History: openIds(rails.History).length,
    Runner: openIds(rails.Runner).length,
    Specs: openIds(rails.Specs).length,
  }
  function updateTabs(next: TabState) {
    const updated = retainPreview(next, scoped.previewId)
    if (shareTabs) setTabState(updated)
    else setTabState(combineTabs({ ...rails, [rail]: updated }))
  }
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
      const parents = byId.get(item.tabs[0])?.parents
      const target = parents && autoGroupFor(grouping, parents, pinning)
      if (target) {
        const merging = row.some((group) => typeof group !== 'string' && group.id === target.id)
        setExpandedGroups((old) => {
          const next = old.filter((key) => key !== item.id && (merging || key !== target.id))
          return merging || item.collapsed ? next : [...next, target.id]
        })
      }
    }
    updateTabs(togglePin(scoped, item))
  }
  const tabBehavior: TabBehavior = {
    keepTabsOpen,
    toggle() {
      if (tabState.previewId) keepOpen(tabState.previewId)
      setTabMode(keepTabsOpen ? 'preview' : 'keep')
    },
    keep: keepOpen,
  }
  function open(
    id: string,
    options: { rail?: EditorRail; path?: Entry[]; groupId?: string; browse?: boolean } = {},
  ) {
    const found = byId.get(id)
    const targetRail = options.rail ?? owner(id)
    navigation.setSection(targetRail)
    const mode = targetRail === 'Collections' ? collectionGrouping : 'custom'
    const preview = options.browse && !keepTabsOpen && found?.node.request && !drafts[id]
    activate(id, targetRail)
    const path = options.path ?? (found?.node.request ? found.parents : [])
    if (mode !== 'custom' && path.length && path.at(-1)?.id !== id) {
      const target = autoGroupFor(mode, path, tabIds(tabState.pinned).includes(id))
      if (target && !expandedGroups.includes(target.id))
        setExpandedGroups([...expandedGroups, target.id])
    }
    // Selecting an existing tab in an automatic view leaves its custom group folded.
    if (mode === 'custom' || !openIds(rails.Collections).includes(id))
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
  function openTool(tab: ToolTab) {
    if (!tools[tab.id]) putTool(tab)
    open(tab.id, { rail: tab.kind })
  }
  function openHistory(snapshot: Entry) {
    const previous = Object.keys(historyEntries).find((id) => historyEntries[id] === snapshot)
    const id = previous ?? crypto.randomUUID()
    if (!previous) setHistoryEntries((old) => ({ ...old, [id]: snapshot }))
    open(id, { rail: 'History' })
  }
  return {
    ids,
    counts,
    rail,
    tools,
    putTool,
    removeTools,
    openTool,
    showCollections,
    activeCollection,
    activeRunner,
    activeHistory,
    historyEntries,
    setHistoryEntries,
    openHistory,
    allTabs: shareTabs ? shownTabs : combineTabs({ ...rails, Collections: grouped }),
    active,
    activate,
    tabState,
    setTabState,
    shownTabs,
    tabNodes,
    tabBehavior,
    grouping,
    collectionGrouping,
    changeGrouping,
    open,
    keepOpen,
    pinTab,
    auto,
    updateTabs,
  }
}
