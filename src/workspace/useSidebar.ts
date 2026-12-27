import { useState } from 'react'
import { isDemo } from '../api'
import type { Entry, Info } from '../model'
import { read, useLocal, useStoredState } from '../preferences'
import type { TabStatus } from './CollectionFilters'
import type { CollectionView, SidebarMode } from './SidebarControls'

export function useSidebar(pref: (key: string) => string, folders: Info[]) {
  const [editorSection, setEditorSection] = useLocal(pref('sidebarSection'), 'Collections')
  // Keep the editor's sidebar independent of the temporary Runner and Specs tabs.
  const [runnerTab, setRunnerTab] = useState<'active' | 'background'>()
  const [specTab, setSpecTab] = useState<'active' | 'background'>()
  const section = runnerTab === 'active' ? 'Runner' : specTab === 'active' ? 'Specs' : editorSection
  function setSection(next: string) {
    if (next === section) return
    setSidebarFilter('')
    if (next === 'Runner') setRunnerTab('active')
    else if (runnerTab) setRunnerTab('background')
    if (next === 'Specs') setSpecTab('active')
    else if (specTab) setSpecTab('background')
    if (next !== 'Runner' && next !== 'Specs') setEditorSection(next)
  }
  function closeRunner() {
    if (section === 'Runner') setSidebarFilter('')
    setRunnerTab(undefined)
  }
  const [sidebarFilter, setSidebarFilter] = useState('')
  const [statusFilters, setStatusFilters] = useLocal<TabStatus[]>(pref('collectionStatusFilters'), [])
  const filteringCollections = section === 'Collections' && (!!sidebarFilter || statusFilters.length > 0)
  const [expanded, expand] = useLocal(pref('expanded'), ['store', 'products', 'orders'])
  const [collectionView, setCollectionView] = useLocal<CollectionView>(pref('collectionView'), 'manual')
  const [showTreeLines, setShowTreeLines] = useLocal('showCollectionTreeLines', true)
  function changeCollectionView(view: CollectionView) {
    setSidebarFilter('')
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
  const [width, setWidth] = useLocal('width', 264)

  function selectSection(s: string) {
    setSection(s)
    if (s !== section) setStatusFilters([])
    setSidebarMode(s === section && sidebar ? 'rail' : 'full')
  }
  return {
    section,
    specTab,
    closeSpecs: () => {
      if (section === 'Specs') setSidebarFilter('')
      setSpecTab(undefined)
    },
    runnerTab,
    closeRunner,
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
