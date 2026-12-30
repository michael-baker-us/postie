import {
  Box,
  Check,
  ChevronRight,
  Clock3,
  createLucideIcon,
  FileCode2,
  RefreshCw,
  Upload,
  Folder,
  FolderOpen,
  Layers,
  LayersPlus,
  ListFilter,
  MoreHorizontal,
  PackagePlus,
  Play,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { Action, Entry, RecordLine } from '../model'
import { TabIndicator, tabStatus } from '../tabs/TabIndicator'
import type { TabState } from '../tabs/tabGroups'
import { SpecSidebar } from '../specs/SpecSidebar'
import type { SpecsState } from '../specs/useSpecs'
import { RunnerSidebar } from '../runner/RunnerSidebar'
import type { RunnerState } from '../runner/useRunner'
import { Method } from '../ui/Method'
import type { Trigger } from '../ui/Popover'
import { CollectionFilters, filterTree, tabStatuses, type TabStatus } from './CollectionFilters'
import { useTreeDrag, type TreeDrop } from './treeDrag'
import { TreeMenu, type TreeMenuTarget } from './TreeMenu'
import { CollectionViewButton } from './SidebarControls'
import { sidebarScale, sidebarWidth, type SidebarState } from './useSidebar'

const PlayPlus = createLucideIcon({
  name: 'play-plus',
  size: 24,
  node: [
    ['path', { d: 'M4 5a2 2 0 0 1 3-1.73l10 6a2 2 0 0 1 0 3.46l-10 6A2 2 0 0 1 4 17Z', key: 'play' }],
    ['path', { d: 'M16 17h6M19 14v6', key: 'plus' }],
  ],
})

function SidebarHandle({ navigation }: { navigation: SidebarState }) {
  const drag = useRef<{
    pointer: number
    start: number
    width: number
    scale: number
    moved: boolean
  } | null>(null)
  const clicks = useRef(0)
  function resize(e: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (current?.pointer !== e.pointerId) return
    const delta = (e.clientX - current.start) / current.scale
    const moved = Math.abs(delta) >= 3
    current.moved ||= moved
    const width = current.width + delta
    // Allow some travel past the minimum, but only a short pull to reopen from the rail.
    const snap = current.width ? sidebarWidth.min - 40 : 32
    const next = width < snap ? 0 : Math.max(sidebarWidth.min, Math.min(navigation.maxWidth, width))
    if (e.type === 'pointermove') {
      navigation.setPreviewWidth(moved ? next : undefined)
      return
    }
    drag.current = null
    navigation.setPreviewWidth(undefined)
    // A browser can fire dblclick after a drag that began on the second click.
    clicks.current = e.type === 'pointerup' && !current.moved ? clicks.current + 1 : 0
    if (e.type !== 'pointerup' || !moved) return
    navigation.setSidebarMode(next ? 'full' : 'rail')
    if (next) navigation.setWidth(next)
  }
  return (
    <div
      className="sideHandle"
      data-tip={
        navigation.sidebar
          ? 'Drag to resize or collapse. Double-click to reset.'
          : 'Drag right to expand. Double-click to reset.'
      }
      onDoubleClick={() => {
        if (clicks.current < 2) return
        navigation.setWidth(sidebarWidth.initial)
        navigation.setSidebarMode('full')
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || drag.current) return
        const panel = e.currentTarget.parentElement!.querySelector('aside')!
        const scale = sidebarScale()
        drag.current = {
          pointer: e.pointerId,
          start: e.clientX,
          width: panel.getBoundingClientRect().width / scale,
          scale,
          moved: false,
        }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={resize}
      onPointerUp={resize}
      onPointerCancel={resize}
      onLostPointerCapture={resize}
    />
  )
}

export function Sidebar({
  navigation,
  counts,
  runner,
  specs,
  roots,
  current,
  tabs,
  unsaved,
  open,
  openHistory,
  action,
  more,
  move,
  env,
  history,
  historySource,
  historyPreview,
}: {
  navigation: SidebarState
  counts: Record<SidebarState['section'], number>
  specs: SpecsState
  runner: RunnerState
  roots: Entry[]
  current: string
  tabs: TabState
  unsaved: ReadonlySet<string>
  open: (id: string, browse?: boolean) => void
  openHistory: (snapshot: Entry, browse: boolean) => void
  action: Action
  more: Trigger
  move: (drop: TreeDrop) => void
  env: string
  history: RecordLine[]
  historySource?: Entry
  historyPreview?: Entry
}) {
  const {
    section,
    selectSection,
    visibleBranches: expanded,
    toggleBranch: toggle,
    showTreeLines,
    sidebarFilter: filter,
    setSidebarFilter: setFilter,
    statusFilters,
    setStatusFilters,
    sidebarMode,
  } = navigation
  const foldersOnly = section === 'Collections' && navigation.collectionView === 'folders'
  const [menu, setMenu] = useState<TreeMenuTarget>()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filterButton = useRef<HTMLButtonElement>(null)
  const [folded, setFolded] = useState<string[]>([])
  const inRunner = section === 'Runner'
  const inSpecs = section === 'Specs'
  const collections = section === 'Collections'
  const drag = useTreeDrag(roots, move)
  const statuses = tabStatuses(tabs, unsaved)
  const query = filter.toLowerCase()
  const active = collections && statusFilters.length > 0
  const filtering = !!query || active
  const results =
    !inRunner && !inSpecs && section !== 'History' && (filtering || (collections && filtersOpen))
      ? filterTree(roots, query, collections ? statusFilters : [], statuses)
      : undefined
  function search(value: string) {
    setFolded([])
    setFilter(value)
  }
  function selectFilters(value: TabStatus[]) {
    setFolded([])
    setStatusFilters(value)
  }
  function toggleRow(id: string) {
    if (!filtering) toggle(id)
    else setFolded((old) => (old.includes(id) ? old.filter((v) => v !== id) : [...old, id]))
  }
  function containsDraft(node: Entry): boolean {
    if (filtering && !results?.visible.has(node.id)) return false
    return unsaved.has(node.id) || !!node.item?.some(containsDraft)
  }
  function tree(nodes: Entry[], depth = 0): ReactNode {
    const visible = nodes.filter((node) =>
      filtering ? results?.visible.has(node.id) : !foldersOnly || node.item,
    )
    if (nodes.length && !visible.length) return null
    return drag.rows(visible, depth, (n) => {
      const hasBranch = n.item && (!active || n.item.some((child) => results?.visible.has(child.id)))
      const show =
        hasBranch && (drag.opened.has(n.id) || (filtering ? !folded.includes(n.id) : expanded.has(n.id)))
      const pinned = statuses.Pinned.has(n.id)
      const preview = statuses.Preview.has(n.id)
      const isOpen = statuses.Open.has(n.id)
      const dirty = unsaved.has(n.id)
      // Show hidden edits at the nearest visible branch, including direct
      // requests under an expanded parent in the folders-only view.
      const hiddenEdits =
        unsaved.size > 0 &&
        n.item &&
        (!show
          ? n.item.some(containsDraft)
          : !filtering && foldersOnly && n.item.some((child) => child.request && unsaved.has(child.id)))
      const changes = dirty ? 'Unsaved changes' : hiddenEdits ? 'Unsaved changes inside' : undefined
      const status = isOpen ? tabStatus(pinned, preview, changes) : changes
      function context(e: React.MouseEvent<HTMLElement>) {
        e.preventDefault()
        e.stopPropagation()
        setMenu({
          node: n,
          trigger: e.currentTarget,
          point: e.type === 'contextmenu' ? { x: e.clientX, y: e.clientY } : undefined,
        })
      }
      return (
        <div
          key={n.id}
          className="treeItem"
          data-drop={drag.preview?.target?.id === n.id ? drag.preview.position : undefined}
          style={{ '--indent': depth * 15 + 13 + 'px' } as React.CSSProperties}
        >
          <div
            role="button"
            data-tree-id={n.id}
            data-dragging={drag.preview?.source.id === n.id || undefined}
            onPointerDown={collections ? (event) => drag.start(event, n) : undefined}
            aria-current={current === n.id ? 'true' : undefined}
            aria-expanded={hasBranch ? show : undefined}
            aria-description={status || undefined}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.currentTarget === e.target) open(n.id, true)
            }}
            onContextMenu={context}
            onClick={(e) => (hasBranch ? toggleRow(n.id) : open(n.id, e.detail < 2))}
            style={{ paddingLeft: depth * 15 + 6 + 'px' }}
            className={'tree ' + (current === n.id ? 'selected ' : '') + (!depth ? 'top' : '')}
          >
            {n.item ? (
              <>
                <ChevronRight size={14} className={!hasBranch ? 'noBranch' : show ? 'rotated' : ''} />
                {depth === 0 ? <Box size={16} /> : show ? <FolderOpen /> : <Folder />}
              </>
            ) : (
              <Method entry={n} />
            )}
            <span className={preview ? 'previewName' : undefined}>{n.name}</span>
            {n.id === env && <Check className="GET" />}
            {(isOpen || changes) && (
              <TabIndicator
                inTree
                name={n.name}
                pinned={pinned}
                preview={preview}
                changes={changes}
                open={isOpen ? () => open(n.id, true) : undefined}
              />
            )}
            <button
              data-tip=""
              aria-label={'Actions for ' + n.name}
              className="hoverOnly"
              aria-expanded={menu?.node.id === n.id}
              onClick={context}
            >
              <MoreHorizontal />
            </button>
          </div>
          {n.item && show && (
            <div className="branch">
              {tree(n.item, depth + 1)}
              {!n.item.length && (
                <button className="add-empty" data-tree-id={n.id} onClick={() => action('request', n)}>
                  Add request
                </button>
              )}
            </div>
          )}
        </div>
      )
    })
  }
  return (
    <>
      <nav ref={navigation.rail}>
        {(
          [
            { name: 'Collections', Icon: Box },
            { name: 'Environments', Icon: Layers },
            { name: 'Runner', Icon: Play },
            { name: 'Specs', Icon: FileCode2 },
            { name: 'History', Icon: Clock3 },
          ] as const
        ).map(({ name, Icon }) => (
          <button
            key={name}
            data-section={name}
            aria-label={name}
            aria-description={counts[name] + (counts[name] === 1 ? ' open tab' : ' open tabs')}
            data-tab-count={counts[name] > 99 ? '99+' : counts[name] || undefined}
            data-tip={counts[name] > 99 ? counts[name] + ' open tabs' : undefined}
            aria-current={section === name || undefined}
            className={section === name ? 'current' : ''}
            onClick={() => {
              search('')
              setFiltersOpen(false)
              selectSection(name)
            }}
          >
            <Icon size={18} />
            {name}
          </button>
        ))}
      </nav>
      <aside
        onKeyDown={(event) => {
          if ((inRunner || inSpecs) && filter && event.key === 'Escape') {
            event.preventDefault()
            search('')
          }
          if (collections && filtersOpen && event.key === 'Escape') {
            setFiltersOpen(false)
            filterButton.current?.focus()
          }
        }}
      >
        <div className="sideTitle">
          <strong>{inRunner ? 'Configurations' : section}</strong>
          <div className="spacer" />
          {collections && <CollectionViewButton navigation={navigation} />}
          {inRunner && (
            <button data-tip="" aria-label="New configuration" onClick={() => runner.open({})}>
              <PlayPlus size={18} />
            </button>
          )}
          {inSpecs && (
            <>
              <button data-tip="" aria-label="Refresh specs" onClick={specs.reload}>
                <RefreshCw size={15} />
              </button>
              <button data-tip="" aria-label="Import spec" onClick={() => action('specImport')}>
                <Upload size={16} />
              </button>
            </>
          )}
          {section === 'History' && (
            <button data-tip="" aria-label="Clear history" onClick={() => action('clear')}>
              <Trash2 />
            </button>
          )}
          {(collections || section === 'Environments') && (
            <>
              <button
                data-tip=""
                aria-label={collections ? 'New collection' : 'New environment'}
                onClick={() => action(collections ? 'collection' : 'environment')}
              >
                {collections ? <PackagePlus size={18} /> : <LayersPlus size={18} />}
              </button>
              <button data-tip="" aria-label="More actions" {...more}>
                <MoreHorizontal size={18} />
              </button>
            </>
          )}
        </div>
        <div className="sidebarSearch">
          {drag.preview?.folder && (
            <div className="rootDrop" data-active={drag.preview.position === 'root' || undefined}>
              <Box size={15} /> Make collection
            </div>
          )}
          <label className="filter">
            <Search size={15} />
            <input
              placeholder={inSpecs ? 'Filter specs' : inRunner ? 'Filter configurations' : 'Filter'}
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            {filter && (
              <button data-tip="" aria-label="Clear search" onClick={() => search('')}>
                <X />
              </button>
            )}
          </label>
          {collections && (
            <button
              ref={filterButton}
              className={'filterButton' + (active ? ' active' : '')}
              data-tip=""
              aria-label="Filter by tab status"
              aria-expanded={filtersOpen}
              aria-controls={filtersOpen ? 'collection-filters' : undefined}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              <ListFilter size={16} />
            </button>
          )}
        </div>
        {collections && results && (
          <CollectionFilters
            expanded={filtersOpen}
            selected={statusFilters}
            change={selectFilters}
            counts={results.counts}
          />
        )}
        <div
          className={collections && showTreeLines ? 'treeview showLines' : 'treeview'}
          {...drag.handlers}
        >
          {inSpecs ? (
            <SpecSidebar
              specs={specs}
              query={query}
              pinned={statuses.Pinned}
              previews={statuses.Preview}
            />
          ) : inRunner ? (
            <RunnerSidebar
              runner={runner}
              collections={roots}
              query={query}
              pinned={statuses.Pinned}
              previews={statuses.Preview}
            />
          ) : section === 'History' ? (
            history.length ? (
              history.map(
                (r, i) =>
                  (r.name + ' ' + r.url).toLowerCase().includes(query) && (
                    <button
                      className="history"
                      aria-current={r.snapshot === historySource || undefined}
                      key={i}
                      onClick={(event) => openHistory(r.snapshot, event.detail < 2)}
                    >
                      <b className={r.method}>{r.method}</b>
                      <span className={r.snapshot === historyPreview ? 'previewName' : undefined}>
                        {r.name}
                      </span>
                      <small>{r.code || 'Error'}</small>
                    </button>
                  ),
              )
            ) : (
              <p>No requests sent yet.</p>
            )
          ) : (
            tree(roots)
          )}
          {!inSpecs &&
            !inRunner &&
            section !== 'History' &&
            (filtering ? !results?.visible.size : !roots.length) && (
              <p>
                {filtering ? 'No matches' : collections ? 'No collections yet.' : 'No environments yet.'}
                {active && (
                  <button
                    className="blue"
                    onClick={() => {
                      search('')
                      selectFilters([])
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </p>
            )}
        </div>
      </aside>
      <div className="treeDragPreview" ref={drag.ghost} aria-hidden="true">
        {drag.preview && (
          <>
            <strong>{drag.preview.source.name}</strong>
            <span>{drag.preview.label}</span>
          </>
        )}
      </div>
      {menu && (
        <TreeMenu
          menu={menu}
          close={() => setMenu(undefined)}
          open={open}
          action={action}
          collections={collections}
          roots={roots}
        />
      )}
      {sidebarMode !== 'hidden' && <SidebarHandle navigation={navigation} />}
    </>
  )
}
