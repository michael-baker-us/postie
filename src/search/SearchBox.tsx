import {
  AppWindow,
  Box,
  Braces,
  Clock3,
  CodeXml,
  FilePenLine,
  FileCode2,
  Folder,
  Globe,
  History,
  Layers,
  Play,
  Settings,
  SquareTerminal,
  TextSearch,
  Waypoints,
  CornerDownLeft,
  ChevronsUpDown,
  Check,
  ListFilter,
  ArrowRight,
  CircleHelp,
} from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isDemo } from '../api'
import type { AppProps } from '../app/session'
import type { AppSettings } from '../app/useSettings'
import type { Requests } from '../editor/useRequests'
import { Popover, isPopover } from '../ui/Popover'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import { SearchInput } from '../ui/SearchList'
import type { WorkspaceState } from '../workspace/useWorkspace'
import { search, sources, type Hit, type Source } from './query'
import { useLibraries } from './useLibraries'

const icons = {
  Requests: Globe,
  Collections: Box,
  Folders: Folder,
  Environments: Layers,
  Variables: Braces,
  Scripts: CodeXml,
  Drafts: FilePenLine,
  Tabs: AppWindow,
  History: Clock3,
  Console: SquareTerminal,
  Responses: CornerDownLeft,
  Specs: FileCode2,
  Runners: Play,
  'Run history': History,
  Settings,
}

function highlighter(terms: string[]) {
  if (!terms.length) return (text: string) => text
  const pattern = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const re = new RegExp('(' + pattern + ')', 'ig')
  return (text: string) => text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

function Row({
  item,
  highlight,
  all,
}: {
  item: Hit
  highlight: ReturnType<typeof highlighter>
  all: boolean
}) {
  const Icon = icons[item.source]
  return (
    <>
      {item.method ? (
        <b className={'method ' + item.method}>{item.method === 'DELETE' ? 'DEL' : item.method}</b>
      ) : (
        <div className="sourceIcon">
          <Icon size={17} />
        </div>
      )}
      <div className="hitText">
        <div>{highlight(item.title)}</div>
        <div>
          {all && item.detail !== item.ws.workspaceName && item.ws.workspaceName + ' / '}
          {highlight(item.detail)}
        </div>
      </div>
      {item.flags?.includes('pinned') && <small>Pinned</small>}
      {item.status && (
        <small
          className={
            Number(item.status) >= 400 || ['Failed', 'Error'].includes(item.status) ? 'failed' : ''
          }
        >
          {item.status}
        </small>
      )}
      <ArrowRight size={14} className="hitArrow" />
    </>
  )
}

type Props = {
  actions: WorkspaceActions
  workspace: WorkspaceState
  results: Requests['results']
  sessions: AppProps['sessions']
  settings: AppSettings
  select: (item: Hit) => void
}
export function SearchBox({ actions, workspace, results, sessions, settings, select }: Props) {
  const { dialog, dialogSet, close } = actions
  const open = dialog === 'search'
  const anchor = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Source[]>([])
  const [index, setIndex] = useState(0)
  const [all, setAll] = useState(false)
  const [limit, setLimit] = useState(60)
  const [help, setHelp] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const { ws, drafts, tabs, history, variables, workspaceName } = workspace
  const local = useMemo(
    () => ({
      drafts,
      unsaved: tabs.unsaved,
      tabs: tabs.allTabs,
      tools: tabs.tools,
      historyEntries: tabs.historyEntries,
      history,
      variables: variables.current,
      results,
    }),
    [workspace, results],
  )
  const space = useMemo(() => ({ ...ws, workspaceName }), [ws, workspaceName])
  const { libraries, errors, loading } = useLibraries(space, local, sessions, settings, all, open)
  const { groups, bySource, terms, total } = useMemo(
    () => search(libraries, query, filters),
    [libraries, query, filters],
  )
  const highlight = useMemo(() => highlighter(terms), [terms])
  const pageSize = filters.length === 1 ? limit : 6
  const hits = groups.flatMap(([, items]) => items.slice(0, pageSize))
  const selected = Math.min(index, Math.max(0, hits.length - 1))
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, query, filters, all])
  useLayoutEffect(() => {
    if (open) return
    anchor.current?.querySelector('input')?.blur()
    setQuery('')
    setFilters([])
    setAll(false)
    setHelp(false)
    setIndex(0)
    setLimit(60)
  }, [open])
  function reset() {
    setIndex(0)
    setLimit(60)
    setHelp(false)
    anchor.current?.querySelector('input')?.focus({ preventScroll: true })
    list.current?.scrollTo(0, 0)
  }
  function choose(next: Source[]) {
    setFilters(next)
    reset()
  }
  let position = 0
  return (
    <>
      <div className="search" role="search" ref={anchor}>
        <SearchInput
          header={{
            open,
            close,
            show: () => dialogSet('search'),
            disabled: !!dialog && !isPopover(dialog),
          }}
          items={hits}
          label="Search Postie"
          placeholder={open ? 'Search names, URLs, scripts, responses…' : 'Search Postie'}
          select={select}
          index={selected}
          setIndex={setIndex}
          query={query}
          setQuery={(text) => {
            setQuery(text)
            reset()
          }}
        />
      </div>
      {open && (
        <Popover name="search" title="Search Postie" close={close} anchor={anchor}>
          <div className="searchTools">
            {!isDemo && (
              <button
                aria-pressed={all}
                onClick={() => {
                  setAll(!all)
                  reset()
                }}
                data-tip="Include saved data and browser sessions from other local workspaces"
              >
                {all ? <Check size={14} /> : <Waypoints size={14} />} All workspaces
              </button>
            )}
            <span>{all ? '' : workspaceName}</span>
            <div className="spacer" />
            <button aria-pressed={help} aria-expanded={help} onClick={() => setHelp(!help)}>
              <CircleHelp size={14} /> Search tips
            </button>
          </div>
          {help && (
            <div className="searchTips">
              <div>Combine words or quote a phrase. Select one or more sources to narrow results.</div>
              {['method:get "products"', 'in:console status:2xx', 'is:unsaved', 'in:responses'].map(
                (example) => (
                  <button
                    key={example}
                    onClick={() => {
                      setQuery(example)
                      choose([])
                    }}
                  >
                    {example}
                  </button>
                ),
              )}
              <div>Other filters include is:pinned, is:open, status:404 and workspace:"My project".</div>
            </div>
          )}
          <div className="searchBody">
            <div role="group" aria-label="Search sources" className="searchSources">
              <button aria-pressed={!filters.length} onClick={() => choose([])}>
                <TextSearch />
                All sources
              </button>
              {sources.map((source) => {
                const Icon = icons[source]
                const checked = filters.includes(source)
                return (
                  <button
                    key={source}
                    aria-label={source}
                    aria-pressed={checked}
                    onClick={() =>
                      choose(checked ? filters.filter((f) => f !== source) : [...filters, source])
                    }
                  >
                    <Icon />
                    {source}
                    <small>{bySource.get(source)!.length}</small>
                  </button>
                )
              })}
            </div>
            <div
              className="scroll searchMatches"
              ref={list}
              id="postie-results"
              role="listbox"
              aria-label="Search results"
            >
              {groups.map(([source, items]) => (
                <div key={source} role="group" aria-label={source}>
                  <div className="searchGroup">
                    {source}
                    <span>{items.length}</span>
                  </div>
                  {items.slice(0, pageSize).map((item) => {
                    const i = position++
                    return (
                      <button
                        className="found"
                        key={i}
                        id={'result-' + i}
                        role="option"
                        aria-selected={selected === i}
                        tabIndex={-1}
                        onClick={() => select(item)}
                      >
                        <Row item={item} highlight={highlight} all={all} />
                      </button>
                    )
                  })}
                  {items.length > pageSize && (
                    <button
                      className="moreHits"
                      onClick={() => (filters.length === 1 ? setLimit(limit + 60) : choose([source]))}
                    >
                      Show more {source.toLowerCase()} <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              ))}
              {!total && !loading && (
                <div className="noHits">
                  <ListFilter size={24} />
                  <strong>No results found.</strong>
                  {filters.length ? (
                    <button className="blue" onClick={() => choose([])}>
                      Clear source filters
                    </button>
                  ) : (
                    <span>Try fewer words or check Search tips.</span>
                  )}
                </div>
              )}
            </div>
          </div>
          {errors.length > 0 && (
            <div className="searchWarning" role="alert">
              Couldn’t search {errors.join(', ')}.
            </div>
          )}
          <div className="searchSummary">
            <span role="status">
              {total} {total === 1 ? 'match' : 'matches'}
              {loading ? ' · Searching…' : ''}
            </span>
            {filters.length > 0 && (
              <button onClick={() => choose([])}>Clear filters ({filters.length})</button>
            )}
            <div className="spacer" />
            <ChevronsUpDown size={14} /> Navigate <CornerDownLeft size={13} /> Open
          </div>
        </Popover>
      )}
    </>
  )
}
