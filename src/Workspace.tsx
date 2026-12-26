import { useState, type ReactNode } from 'react'
import {
  Plus,
  Folder,
  Box,
  ChevronRight,
  MoreHorizontal,
  Layers,
  Clock3,
  Search,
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

export function Method({ entry }: { entry: Entry }) {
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
  open,
  action,
  env,
  history,
  expanded,
  toggle,
}: {
  section: string
  setSection: (s: string) => void
  roots: Entry[]
  current: string
  open: (id: string) => void
  action: Action
  env: string
  history: RecordLine[]
  expanded: string[]
  toggle: (id: string) => void
}) {
  const [filter, setFilter] = useState('')
  const [menu, setMenu] = useState<{ x: number; y: number; node: Entry }>()
  const collections = section === 'Collections'
  const query = filter.toLowerCase()
  function match(n: Entry): boolean {
    return (n.name + ' ' + (n.request?.url || '')).toLowerCase().includes(query) || !!n.item?.some(match)
  }
  function tree(nodes: Entry[], depth = 0, all = false): ReactNode {
    return nodes
      .filter((node) => all || match(node))
      .map((n) => {
        const show = query || expanded.includes(n.id)
        function context(e: React.MouseEvent) {
          e.preventDefault()
          e.stopPropagation()
          setMenu({ x: e.clientX, y: Math.min(e.clientY, window.innerHeight - 370), node: n })
        }
        return (
          <div key={n.id}>
            <div
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') open(n.id)
              }}
              onContextMenu={context}
              onClick={() => (n.item ? toggle(n.id) : open(n.id))}
              style={{ paddingLeft: depth * 15 + 6 + 'px' }}
              className={'tree ' + (current === n.id ? 'selected ' : '') + (!depth ? 'top' : '')}
            >
              {n.item ? (
                <>
                  <ChevronRight size={14} className={show ? 'rotated' : ''} />
                  {depth === 0 ? <Box size={16} /> : show ? <FolderOpen /> : <Folder />}
                </>
              ) : (
                <Method entry={n} />
              )}
              <span>{n.name}</span>
              {n.id === env && <Check className="GET" />}
              <button title={'Actions for ' + n.name} className="hoverOnly" onClick={context}>
                <MoreHorizontal />
              </button>
            </div>
            {n.item && show && (
              <div
                className="branch"
                style={{ '--indent': depth * 15 + 13 + 'px' } as React.CSSProperties}
              >
                {tree(n.item, depth + 1, all || n.name.toLowerCase().includes(query))}
                {!n.item.length && (
                  <button className="add-empty" onClick={() => action('request', n)}>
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
              setFilter('')
              setSection(name)
            }}
          >
            <Icon size={21} />
            {name}
          </button>
        ))}
      </nav>
      <aside>
        <div className="sideTitle">
          <strong>{section}</strong>
          <div className="spacer" />
          {section === 'History' ? (
            <button title="Clear history" onClick={() => action('clear')}>
              <Trash2 />
            </button>
          ) : (
            <>
              <button
                title={collections ? 'New collection' : 'New environment'}
                onClick={() => action(collections ? 'collection' : 'environment')}
              >
                <Plus size={18} />
              </button>
              <button title="More actions" onClick={() => action('more')}>
                <MoreHorizontal size={18} />
              </button>
            </>
          )}
        </div>
        <label className="filter">
          <Search size={15} />
          <input placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {filter && (
            <button onClick={() => setFilter('')}>
              <X />
            </button>
          )}
        </label>
        <div className="treeview">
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
          {section !== 'History' && !roots.some(match) && (
            <p>{query ? 'No matches' : 'Use + to get started.'}</p>
          )}
        </div>
      </aside>
      {menu && (
        <>
          <div className="dismiss" onClick={() => setMenu(undefined)} />
          <div
            className="menu fixed"
            style={{ left: menu.x, top: menu.y }}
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
            {!roots.some((r) => r.id === menu.node.id) && (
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
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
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
          <button title="Close" onClick={close}>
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
        Import Postman v2 collections and environments. Review imported URLs and scripts before sending
        requests.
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
  const matches = items.filter(({ node }) =>
    (node.name + ' ' + (node.request?.url || '')).toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <div className="form">
      <input
        autoFocus
        placeholder="Search requests, folders and environments"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && matches.length) open(matches[0].node.id)
        }}
      />
      <div className="scroll">
        {matches.map(({ node, parents }) => (
          <button className="found" key={node.id} onClick={() => open(node.id)}>
            <Method entry={node} />
            {node.name}
            <span className="spacer" />
            <small>{parents.map((p) => p.name).join(' / ')}</small>
          </button>
        ))}
        {!matches.length && <p>No results found.</p>}
      </div>
    </div>
  )
}
