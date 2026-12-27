import { useState } from 'react'
import { isDemo } from '../api'
import type { Entry, Info } from '../model'
import { read, useLocal, useStoredState } from '../preferences'
import type { TabStatus } from './CollectionFilters'
import type { CollectionView, SidebarMode } from './SidebarControls'

export function useSidebar(pref: (key: string) => string, folders: Info[]) {
  const [editorSection, setEditorSection] = useLocal(pref('sidebarSection'), 'Collections')
  // Browsing a library and opening its editor are separate actions, even after reload.
  type Tool = 'Runner' | 'Specs'
  const [sidebarTool, setSidebarTool] = useLocal<Tool | null>(pref('activeSidebarTool'), null)
  const [activeTool, setActiveTool] = useLocal<Tool | null>(pref('activeToolTab'), null)
  const [opened, setOpened] = useState(() => ({
    Runner: activeTool === 'Runner',
    Specs: activeTool === 'Specs',
  }))
  const section = sidebarTool ?? editorSection
  function setSection(next: string) {
    if (next === section) return
    setSidebarFilter('')
    if (next === 'Runner' || next === 'Specs') setSidebarTool(next)
    else {
      setSidebarTool(null)
      setActiveTool(null)
      setEditorSection(next)
    }
  }
  function openTool(tool: Tool) {
    setSection(tool)
    setOpened((old) => ({ ...old, [tool]: true }))
    setActiveTool(tool)
  }
  function closeTool(tool: Tool) {
    if (activeTool === tool) {
      setActiveTool(null)
      if (section === tool) setSection(editorSection)
    }
    setOpened((old) => ({ ...old, [tool]: false }))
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
    activeTool,
    openTool,
    specTab: opened.Specs,
    closeSpecs: () => closeTool('Specs'),
    runnerTab: opened.Runner,
    closeRunner: () => closeTool('Runner'),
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
