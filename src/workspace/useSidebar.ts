import { useState } from 'react'
import type { EditorRail } from '../tabs/railTabs'
import { isDemo } from '../api'
import type { Entry, Info } from '../model'
import { read, useLocal, useStoredState } from '../preferences'
import type { TabStatus } from './CollectionFilters'
import type { CollectionView, SidebarMode } from './SidebarControls'

export const sidebarWidth = { min: 200, max: 420, initial: 264 }

export function useSidebar(pref: (key: string) => string, folders: Info[], close: () => void) {
  const [editorSection, setEditorSection] = useLocal<Exclude<EditorRail, Tool>>(
    pref('sidebarSection'),
    'Collections',
  )
  // Browsing a library and opening its editor are separate actions, even after reload.
  type Tool = 'Runner' | 'Specs'
  const [sidebarTool, setSidebarTool] = useLocal<Tool | null>(pref('activeSidebarTool'), null)
  const section = sidebarTool ?? editorSection
  const [shareTabs, setShareTabs] = useLocal('shareTabs', false)
  // Browsing the rail in shared mode leaves the selected tab in front.
  const [selectedSection, selectTabSection] = useLocal<EditorRail>(pref('tabSection'), section)
  const tabSection = shareTabs ? selectedSection : section
  function toggleSharedTabs() {
    if (!shareTabs) selectTabSection(section)
    setShareTabs(!shareTabs)
  }
  function setSection(next: EditorRail, browse = false) {
    if (!browse || !shareTabs) selectTabSection(next)
    if (next === section) return
    if (!browse || !shareTabs) close()
    setSidebarFilter('')
    if (next === 'Runner' || next === 'Specs') setSidebarTool(next)
    else {
      setSidebarTool(null)
      setEditorSection(next)
    }
  }
  const [sidebarFilter, setSidebarFilter] = useState('')
  const [statusFilters, setStatusFilters] = useLocal<TabStatus[]>(pref('collectionStatusFilters'), [])
  const filteringCollections = section === 'Collections' && (!!sidebarFilter || statusFilters.length > 0)
  const [expanded, expand] = useLocal(pref('expanded'), ['store', 'products', 'orders'])
  const [collectionView, setCollectionView] = useLocal<CollectionView>(pref('collectionView'), 'manual')
  const [showTreeLines, setShowTreeLines] = useLocal('showCollectionTreeLines', true)
  function changeCollectionView(view: CollectionView) {
    if (section === 'Collections') setSidebarFilter('')
    setStatusFilters([])
    setCollectionView(view)
  }
  // Presets are projections of the tree. Keep the last custom branches independent.
  const visibleBranches = new Set(
    collectionView === 'collections'
      ? []
      : collectionView === 'folders'
        ? folders.filter(({ node }) => node.item?.some((child) => child.item)).map(({ node }) => node.id)
        : expanded,
  )
  function toggleBranch(id: string) {
    const next = new Set(visibleBranches)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    expand([...next])
    setCollectionView('manual')
  }
  function reveal(path: Entry[]) {
    if (!path.length) return
    setCollectionView('manual')
    expand((old) => [...new Set([...old, ...path.map((n) => n.id)])])
  }
  const [sidebarMode, setSidebarMode] = useStoredState<SidebarMode>('sidebar', () => {
    if (isDemo && window.innerWidth < 700) return 'hidden'
    const saved = read<SidebarMode | boolean>('sidebar', 'full')
    // The previous collapsed setting left the navigation rail visible.
    if (saved === false || saved === 'rail') return 'rail'
    return saved === 'hidden' ? 'hidden' : 'full'
  })
  const sidebar = sidebarMode === 'full'
  const [width, setWidth] = useLocal('width', sidebarWidth.initial)

  function selectSection(s: EditorRail) {
    setSection(s, true)
    if (s !== section) setStatusFilters([])
    setSidebarMode(s === section && sidebar ? 'rail' : 'full')
  }
  return {
    section,
    tabSection,
    selectTabSection,
    shareTabs,
    toggleSharedTabs,
    setSection,
    selectSection,
    sidebarFilter,
    setSidebarFilter,
    statusFilters,
    setStatusFilters,
    filteringCollections,
    collectionView,
    changeCollectionView,
    visibleBranches,
    toggleBranch,
    reveal,
    showTreeLines,
    setShowTreeLines,
    sidebarMode,
    setSidebarMode,
    sidebar,
    width,
    setWidth,
  }
}
export type SidebarState = ReturnType<typeof useSidebar>
