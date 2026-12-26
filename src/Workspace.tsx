import { isPopover, Popover, type Trigger } from './Popover'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  AppWindow,
  Pin,
  Plus,
  Folder,
  Box,
  ChevronRight,
  MoreHorizontal,
  Layers,
  Clock3,
  Search,
  ListFilter,
  X,
  FolderOpen,
  FolderPlus,
  FilePlus2,
  Play,
  Copy,
  Trash2,
  Pencil,
  Upload,
  Download,
  ArrowRight,
  Check,
  ArrowUp,
  ArrowDown,
  FolderInput,
} from 'lucide-react'
import { type Entry, type Info, type Result } from './model'
import type { TabState } from './tabGroups'
import { CollectionFilters, filterTree, tabStatuses, type TabStatus } from './CollectionFilters'
import { useTreeDrag, type TreeDrop } from './treeDrag'

export function Method({ entry, collection }: { entry: Entry; collection?: boolean }) {
  if (collection && entry.item) return <Box />
  const method = entry.request?.method
  return method ? (
    <b className={'method ' + method}>{method === 'DELETE' ? 'DEL' : method}</b>
  ) : entry.values ? (
    <Layers />
  ) : (
    <Folder />
  )
}
export type Action = (action: string, entry?: Entry) => void
export type RecordLine = { snapshot: Entry } & Pick<
  Result,
  'method' | 'url' | 'id' | 'name' | 'code' | 'ms' | 'logs' | 'error'
>

export function Sidebar({
  section,
  setSection,
  roots,
  current,
  tabs,
  unsaved,
  open,
  action,
  more,
  move,
  env,
  history,
  expanded,
  showTreeLines,
  toggle,
  foldersOnly,
  filter,
  setFilter,
  statusFilters,
  setStatusFilters,
}: {
  section: string
  setSection: (s: string) => void
  roots: Entry[]
  current: string
  tabs: TabState
  unsaved: ReadonlySet<string>
  open: (id: string, browse?: boolean) => void
  action: Action
  more: Trigger
  move: (drop: TreeDrop) => void
  env: string
  history: RecordLine[]
  expanded: ReadonlySet<string>
  showTreeLines: boolean
  toggle: (id: string) => void
  foldersOnly: boolean
  filter: string
  setFilter: (value: string) => void
  statusFilters: TabStatus[]
  setStatusFilters: (value: TabStatus[]) => void
}) {
  const [menu, setMenu] = useState<{
    node: Entry
    trigger: HTMLElement
    point?: { x: number; y: number }
  }>()
  const menuRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!menu) return
    const panel = menuRef.current!
    const { trigger, point } = menu
    function place() {
      const anchor = trigger.getBoundingClientRect()
      const { width, height } = panel.getBoundingClientRect()
      const left = point?.x ?? anchor.right - width
      const below = point?.y ?? anchor.bottom + 3
      const above = (point?.y ?? anchor.top - 3) - height
      const bottom = window.innerHeight - height - 8
      const top = below > bottom && above >= 8 ? above : below
      panel.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px'
      panel.style.top = Math.max(8, Math.min(top, bottom)) + 'px'
    }
    place()
    panel.querySelector('button')?.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [menu])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filterButton = useRef<HTMLButtonElement>(null)
  const [folded, setFolded] = useState<string[]>([])
  const collections = section === 'Collections'
  const drag = useTreeDrag(roots, move)
  const statuses = tabStatuses(tabs, unsaved)
  const query = filter.toLowerCase()
  const active = collections && statusFilters.length > 0
  const filtering = !!query || active
  const results =
    section !== 'History' && (filtering || (collections && filtersOpen))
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
    return nodes
      .filter((node) => (filtering ? results?.visible.has(node.id) : !foldersOnly || node.item))
      .map((n) => {
        const hasBranch = n.item && (!active || n.item.some((child) => results?.visible.has(child.id)))
        const show =
          hasBranch &&
          (drag.opened.has(n.id) || (filtering ? !folded.includes(n.id) : expanded.has(n.id)))
        const pinned = statuses.Pinned.has(n.id)
        const preview = tabs.previewId === n.id
        const isOpen = collections && statuses.Open.has(n.id)
        const tabLabel = pinned ? 'Pinned tab' : preview ? 'Preview tab' : 'Open tab'
        const dirty = unsaved.has(n.id)
        // Show hidden edits at the nearest visible branch, including direct
        // requests under an expanded parent in the folders-only view.
        const hiddenEdits =
          unsaved.size > 0 &&
          n.item &&
          (!show
            ? n.item.some(containsDraft)
            : !filtering &&
              foldersOnly &&
              n.item.some((child) => child.request && unsaved.has(child.id)))
        const changes = dirty ? 'Unsaved changes' : hiddenEdits ? 'Unsaved changes inside' : undefined
        const status = [isOpen && tabLabel, changes].filter(Boolean).join(' · ')
        const marker = changes && (
          <i
            className={dirty ? 'treeUnsaved' : 'treeUnsaved inside'}
            data-tip={changes}
            aria-hidden="true"
          />
        )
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
                if (e.key === 'Enter' && e.currentTarget === e.target) open(n.id, collections)
              }}
              onContextMenu={context}
              onClick={(e) => (hasBranch ? toggleRow(n.id) : open(n.id, collections && e.detail < 2))}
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
              {isOpen ? (
                <button
                  className="treeTab"
                  data-tip={status + ' · Show ' + n.name}
                  aria-label={'Show tab for ' + n.name}
                  aria-description={changes}
                  onClick={(event) => {
                    event.stopPropagation()
                    open(n.id, true)
                  }}
                >
                  {pinned ? <Pin size={14} /> : <AppWindow size={14} />}
                  {marker}
                </button>
              ) : (
                marker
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
      <nav>
        {[
          { name: 'Collections', Icon: Box },
          { name: 'Environments', Icon: Layers },
          { name: 'History', Icon: Clock3 },
        ].map(({ name, Icon }) => (
          <button
            key={name}
            className={section === name ? 'current' : ''}
            onClick={() => {
              search('')
              setFiltersOpen(false)
              setSection(name)
            }}
          >
            <Icon size={18} />
            {name}
          </button>
        ))}
      </nav>
      <aside
        onKeyDown={(event) => {
          if (collections && filtersOpen && event.key === 'Escape') {
            setFiltersOpen(false)
            filterButton.current?.focus()
          }
        }}
      >
        <div className="sideTitle">
          <strong>{section}</strong>
          <div className="spacer" />
          {section === 'History' ? (
            <button data-tip="" aria-label="Clear history" onClick={() => action('clear')}>
              <Trash2 />
            </button>
          ) : (
            <>
              <button
                data-tip=""
                aria-label={collections ? 'New collection' : 'New environment'}
                onClick={() => action(collections ? 'collection' : 'environment')}
              >
                <Plus size={18} />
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
            <input placeholder="Filter" value={filter} onChange={(e) => search(e.target.value)} />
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
          {section === 'History' ? (
            history.length ? (
              history.map(
                (r, i) =>
                  (r.name + ' ' + r.url).toLowerCase().includes(query) && (
                    <button className="history" key={i} onClick={() => action('history', r.snapshot)}>
                      <b className={r.method}>{r.method}</b>
                      <span>{r.name}</span>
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
          {section !== 'History' && (filtering ? !results?.visible.size : !roots.length) && (
            <p>
              {filtering ? 'No matches' : 'Use + to get started.'}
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
        <>
          <div className="dismiss" onClick={() => setMenu(undefined)} />
          <div
            ref={menuRef}
            className={
              'menu fixed treeMenu' + (collections && roots.includes(menu.node) ? ' collectionMenu' : '')
            }
            role="group"
            aria-label={'Actions for ' + menu.node.name}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                setMenu(undefined)
                menu.trigger.focus({ preventScroll: true })
              }
            }}
            onClick={() => setMenu(undefined)}
          >
            <button onClick={() => open(menu.node.id)}>
              <ArrowRight />
              Open
            </button>
            {menu.node.item && (
              <>
                <button onClick={() => action('request', menu.node)}>
                  <FilePlus2 />
                  Add request
                </button>
                <button onClick={() => action('folder', menu.node)}>
                  <FolderPlus />
                  Add folder
                </button>
                <button onClick={() => action('run', menu.node)}>
                  <Play />
                  Run
                </button>
              </>
            )}
            {menu.node.values && (
              <button onClick={() => action('activate', menu.node)}>
                <Check />
                Set active
              </button>
            )}
            {roots.some((r) => r.id === menu.node.id) && (
              <button onClick={() => action('export', menu.node)}>
                <Download />
                Export for Newman
              </button>
            )}
            <hr />
            <button onClick={() => action('rename', menu.node)}>
              <Pencil />
              Rename
            </button>
            <button onClick={() => action('duplicate', menu.node)}>
              <Copy />
              Duplicate
            </button>
            {collections && (
              <>
                <button onClick={() => action('move', menu.node)}>
                  <FolderInput />
                  Move to…
                </button>
                <button onClick={() => action('up', menu.node)}>
                  <ArrowUp />
                  Move up
                </button>
                <button onClick={() => action('down', menu.node)}>
                  <ArrowDown />
                  Move down
                </button>
              </>
            )}
            <hr />
            <button className="DELETE" onClick={() => action('delete', menu.node)}>
              <Trash2 />
              Delete
            </button>
          </div>
        </>
      )}
    </>
  )
}

export function Modal({
  name,
  title,
  close,
  children,
  wide = false,
}: {
  name: string
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  if (isPopover(name))
    return (
      <Popover key={name} name={name} title={title} close={close}>
        {children}
      </Popover>
    )
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-label={title} className={'modal ' + (wide ? 'wide' : '')}>
        <div className="modalTitle">
          <strong>{title}</strong>
          <div className="spacer" />
          <button data-tip="" aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}
export function Importer({ importFiles }: { importFiles: (files: unknown[]) => Promise<void> }) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  async function submit(files?: FileList) {
    try {
      const values = files
        ? await Promise.all(Array.from(files).map(async (f) => JSON.parse(await f.text())))
        : [JSON.parse(raw)]
      await importFiles(values)
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <div className="form">
      <label
        className="drop"
        tabIndex={0}
        role="button"
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.click()
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          submit(e.dataTransfer.files)
        }}
      >
        <Upload size={24} />
        Drop files here or click to browse
        <input
          type="file"
          multiple
          accept=".json"
          onChange={(e) => {
            if (e.target.files?.length) submit(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
      <p>
        Import v2.0 or v2.1 collections and environments from JSON files. Review imported URLs and
        scripts before sending requests.
      </p>
      <textarea placeholder="Or paste JSON here" value={raw} onChange={(e) => setRaw(e.target.value)} />
      {error && <div className="error">{error}</div>}
      <button className="solid" disabled={!raw} onClick={() => submit()}>
        Import JSON
      </button>
    </div>
  )
}

export function SearchBox({ items, open }: { items: Info[]; open: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const term = query.trim().toLowerCase()
  const matches = items.filter(({ node }) =>
    (node.name + ' ' + (node.request?.url || '')).toLowerCase().includes(term),
  )
  useLayoutEffect(() => {
    results.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])
  return (
    <>
      <div className="searchInput">
        <Search size={16} />
        <input
          ref={input}
          autoComplete="off"
          type="search"
          role="combobox"
          aria-label="Search Postie"
          aria-expanded="true"
          aria-controls="postie-results"
          aria-activedescendant={matches[index] ? 'result-' + index : undefined}
          placeholder="Search requests, folders and environments"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setIndex(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !matches.length) return
            if (event.key === 'Enter') open(matches[index].node.id)
            else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setIndex((index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
            }
          }}
        />
        {query && (
          <button
            type="button"
            data-tip=""
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              setIndex(0)
              input.current?.focus()
            }}
          >
            <X size={15} />
          </button>
        )}
        <kbd>Esc</kbd>
      </div>
      <div
        className="scroll"
        ref={results}
        id="postie-results"
        role="listbox"
        aria-label="Search results"
      >
        {matches.map(({ node, parents }, i) => (
          <button
            className="found"
            key={node.id}
            id={'result-' + i}
            role="option"
            aria-selected={index === i}
            tabIndex={-1}
            onClick={() => open(node.id)}
          >
            <Method entry={node} collection={!parents.length} />
            <span>{node.name}</span>
            <small>{parents.map((p) => p.name).join(' / ')}</small>
          </button>
        ))}
        {!matches.length && <p role="status">No results found.</p>}
      </div>
    </>
  )
}
