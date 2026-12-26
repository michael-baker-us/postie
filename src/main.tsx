import { TimeoutField } from './NumberField'
import { Dropdown, folderOption } from './Dropdown'
import { read, useLocal, useStoredState } from './preferences'
import { ControlTooltip, mod } from './ControlTooltip'
import { popoverTrigger, type PopoverName } from './Popover'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronDown,
  Plus,
  ArrowDownToLine,
  Search,
  Play,
  Settings,
  Keyboard,
  ALargeSmall,
  HardDrive,
  Layers,
  Eye,
  Box,
  Folder,
  Check,
  ChevronsDownUp,
  FolderOpen,
  Globe,
  SquareTerminal,
} from 'lucide-react'
import {
  api,
  download,
  flatten,
  selected,
  newRequest,
  run,
  type Entry,
  type Config,
  type Capture,
  type Row,
  type Workspace,
  type Result,
} from './model'
import { VariableProvider } from './Variables'
import { CodeSnippet } from './CodeSnippet'
import { sameEntry } from './drafts'
import { Editor, type RequestView } from './Editor'
import {
  SplitControls,
  updateSplit,
  type Layout,
  type LegacySplitSizes,
  type SplitState,
} from './SplitView'
import { Response } from './Response'
import { CaptureForm, type PickSource } from './Capture'
import { Runner, type Execute } from './Runner'
import { OpenTabs } from './OpenTabs'
import { ConsolePanel } from './ConsolePanel'
import { ThemeButtons, ThemePicker, useTheme } from './Themes'
import { WorkspacePicker } from './WorkspacePicker'
import {
  ChangeButtons,
  restoredTabs,
  useChangeHistory,
  type Change,
  type ChangeStacks,
} from './changeHistory'
import { moveTreeItem, type TreeDrop } from './treeDrag'
import { footerShortcuts, runFooterShortcut } from './footerShortcuts'
import type { TabStatus } from './CollectionFilters'
import {
  FooterButton,
  SidebarButton,
  SidebarControls,
  type SidebarMode,
  KeepTabsOption,
  type CollectionView,
  type TabBehavior,
} from './SidebarControls'
import {
  autoGroupFor,
  filterTabs,
  groupRequests,
  openTab,
  previewRequest,
  retainPreview,
  tabIds,
  togglePin,
  type TabGrouping,
  type TabItem,
  type TabState,
} from './tabGroups'
import { Modal, Sidebar, Importer, SearchBox, type RecordLine, type Action } from './Workspace'
import './style.css'

const labels: Record<string, string> = {
  move: 'Move to',
  new: 'Create new',
  request: 'Save request',
  folder: 'New folder',
  collection: 'New collection',
  environment: 'New environment',
  rename: 'Rename',
  delete: 'Delete',
  import: 'Import',
  export: 'Export for Newman',
  search: 'Search Postie',
  run: 'Collection Runner',
  themes: 'Color theme',
  settings: 'Settings',
  requestSettings: 'Settings',
  shortcuts: 'Keyboard shortcuts',
  code: 'Code snippet',
  more: 'Workspace actions',
  workspace: 'Local workspaces',
  local: 'Local workspaces',
  env: 'Select environment',
  peek: 'Environment variables',
  close: 'Unsaved changes',
}
const shortcuts = [
  ['Undo', 'Z'],
  ['Redo', 'Shift + Z'],
  ['New request', 'N'],
  ['Save', 'S'],
  ['Send', 'Enter'],
  ['Search', 'K'],
  ['Import', 'I'],
  ['Open settings', ','],
]
const cmd = mod === 'Meta' ? '⌘' : 'Ctrl'
const pick = (ws: Workspace, id: string) =>
  flatten([...ws.collections, ...ws.environments]).find((i) => i.node.id === id)
const without = (obj: Record<string, Entry>, ids: string[]) =>
  Object.fromEntries(Object.entries(obj).filter(([key]) => !ids.includes(key)))
const clone = (node: Entry): Entry => ({
  ...node,
  id: crypto.randomUUID(),
  ...(node.item && { item: node.item.map(clone) }),
})
// Keep drafts, authentication state and responses in this browser tab only.
type Session = {
  ws: Workspace
  drafts: Record<string, Entry>
  tabs: TabState
  active: string
  variables: Map<string, Row[]>
  cookies: unknown
  history: RecordLine[]
  results: Record<string, Result>
  stacks: ChangeStacks
}

function App({
  initial,
  session,
  switchTo,
  inactiveDrafts,
}: {
  initial: Workspace
  session?: Session
  switchTo: (workspace: Workspace, current: Session) => void
  inactiveDrafts: boolean
}) {
  const [workspaceName, renameWorkspace] = useState(initial.workspaceName)
  const [drafts, setDrafts] = useState<Record<string, Entry>>(session?.drafts ?? {})
  // Retain the existing workspace's preference keys when upgrading.
  const pref = (key: string) =>
    initial.workspaceId === 'default' ? key : 'workspace.' + initial.workspaceId + '.' + key
  const [ws, setWs] = useState(initial)
  const currentWs = useRef(ws)
  const [section, setSection] = useLocal(pref('sidebarSection'), 'Collections')
  const [sidebarFilter, setSidebarFilter] = useState('')
  const [statusFilters, setStatusFilters] = useLocal<TabStatus[]>(pref('collectionStatusFilters'), [])
  const filteringCollections = section === 'Collections' && (!!sidebarFilter || statusFilters.length > 0)
  const groupList = useMemo(() => flatten(ws.collections), [ws.collections])
  const items = [...groupList, ...flatten(ws.environments)]
  const folders = groupList.filter((i) => i.node.item)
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
  const requestView = useLocal<RequestView>('requestView', { tab: 'Params', script: 'prerequest' })
  const [env, setEnv] = useLocal(
    pref('environment'),
    initial.environments.find((n) => n.id === 'development')?.id ?? '',
  )
  const environment = ws.environments.find((n) => n.id === env)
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
  const theme = useTheme()
  const [appSize, setAppSize] = useLocal<'Small' | 'Medium' | 'Large'>('appSize', 'Medium')
  const [config, setConfig] = useLocal<Config>('config', { timeout: 30000, redirects: true })
  const [sideBySide, setSideBySide] = useLocal('sideBySide', false)
  const direction = sideBySide ? 'vertical' : 'horizontal'
  const [split, setSplit] = useStoredState<SplitState>('split', () => {
    const saved = read<SplitState | null>('split', null)
    if (saved) return saved
    const old = read<LegacySplitSizes>('splitSizes', {})
    return { size: old[direction], hidden: old.hidden?.[direction], manual: old.manual?.[direction] }
  })
  const splitPreview: Layout['preview'] = useRef(null)
  const stackedDefault = useRef<number>(36)
  function toggleLayout() {
    // Freeze the responsive default at its current percentage before changing axes.
    if (split.size == null) setSplit({ ...split, size: sideBySide ? 50 : stackedDefault.current })
    setSideBySide(!sideBySide)
  }
  const layout: Layout = {
    direction,
    preview: splitPreview,
    stackedDefault,
    position: split,
    change: (position) => setSplit((previous) => updateSplit(previous, position)),
  }
  const [autocomplete, setAutocomplete] = useLocal('autocomplete', true)
  const [sidebarMode, setSidebarMode] = useStoredState<SidebarMode>('sidebar', () => {
    const saved = read<SidebarMode | boolean>('sidebar', 'full')
    // The previous collapsed setting left the navigation rail visible.
    if (saved === false || saved === 'rail') return 'rail'
    return saved === 'hidden' ? 'hidden' : 'full'
  })
  const sidebar = sidebarMode === 'full'
  const saving = useRef<string | null>(null)
  const [results, setResults] = useState<Record<string, Result>>(session?.results ?? {})
  const [history, setHistory] = useState<RecordLine[]>(session?.history ?? [])
  const [consoleOpen, showConsole] = useLocal('consoleOpen', false)
  const [consoleHeight, setConsoleHeight] = useLocal<number | null>('consoleHeight', null)
  const tabStrip = useRef<HTMLDivElement>(null)
  const footer = useRef<HTMLElement>(null)
  const [dialog, dialogSet] = useState('')
  const [captureSource, setCaptureSource] = useState<PickSource & { id: number }>({ id: 0 })
  const [captureLine, setCaptureLine] = useState<number>()
  const [target, setTarget] = useState<Entry>()
  const [name, setName] = useState('')
  const [missingName, setMissingName] = useState(false)
  const [parent, setParent] = useState('')
  const [toast, notify] = useState('')
  const timer = useRef<number>(0)
  const [sending, setSending] = useState<'request' | 'download'>()
  const busy = !!sending
  const [running, setRunning] = useState(false)
  const control = useRef<AbortController | null>(null)
  const cookies = useRef<unknown>(session?.cookies)
  const variables = useRef(session?.variables ?? new Map<string, Row[]>())
  const [width, setWidth] = useLocal('width', 264)
  const sidebarOffset = useRef(0)
  const info = items.find((i) => i.node.id === active)
  const draft = drafts[active]
  const entry = draft && info?.node.item ? { ...draft, item: info.node.item } : draft || info?.node
  const parents = info?.parents || []
  const scopeId = parents[0]?.id || 'temp'
  const collectionRows = variables.current.get(scopeId) ?? (drafts[scopeId] || parents[0])?.variable
  const tabNodes = tabIds([...shownTabs.pinned, ...shownTabs.tabs])
    .map((id) => drafts[id] || items.find((i) => i.node.id === id)?.node)
    .filter(Boolean) as Entry[]
  const displayed = section === 'Collections' ? ws.collections : ws.environments
  function message(text: string) {
    notify(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 3500)
  }
  const snapshot = {
    ws,
    drafts,
    variables: variables.current,
    tabs: tabState,
    active,
    env,
    view: requestView[0],
  }
  const changes = useChangeHistory(
    snapshot,
    (next, change) => {
      const focus = change.edit ?? change.save
      const restored = restoredTabs(snapshot, next, change)
      currentWs.current = next.ws
      setWs(next.ws)
      setDrafts(next.drafts)
      setTabState(restored.tabs)
      activate(restored.active)
      if (focus && focus === restored.active && next.active === focus) requestView[1](next.view)
      if (change.scope) {
        const rows = next.variables.get(change.scope)
        if (rows) variables.current.set(change.scope, rows)
        else variables.current.delete(change.scope)
      }
      if (
        (env && !next.ws.environments.some((n) => n.id === env)) ||
        (next.env && !ws.environments.some((n) => n.id === next.env))
      )
        setEnv(next.env)
      if (restored.active && restored.active !== active) {
        const found = pick(next.ws, restored.active)
        if (found?.node.values) setSection('Environments')
        else if (found) {
          setSection('Collections')
          if (!filteringCollections && collectionView === 'manual') reveal(found.parents)
        }
      }
    },
    message,
    session?.stacks,
  )
  const historyBlocked = busy || running || !!dialog
  function popup(name: PopoverName) {
    return popoverTrigger(name, dialog, dialogSet)
  }
  function close() {
    if (!running) dialogSet('')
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
  function removeTabs(list: string[], deleting = false) {
    if (!deleting && list.some((id) => drafts[id]))
      changes.record({ label: 'discard changes', discarded: list })
    const keep = (id: string) => !list.includes(id)
    const pinned = filterTabs(tabState.pinned, keep)
    const tabs = filterTabs(tabState.tabs, keep)
    setTabState(retainPreview({ pinned, tabs }, tabState.previewId))
    if (list.includes(active)) {
      close()
      activate(tabNodes.findLast((node) => keep(node.id))?.id || '')
    }
    setDrafts((old) => without(old, list))
  }
  function updateDraft(next: Entry, saved?: Entry) {
    const clean = saving.current !== next.id && saved && sameEntry(next, saved)
    setDrafts((old) => (clean ? without(old, [next.id]) : { ...old, [next.id]: next }))
    return !clean
  }
  function newTab(groupId?: string) {
    const request = newRequest()
    changes.record({ label: 'new request' })
    setDrafts((old) => ({ ...old, [request.id]: request }))
    open(request.id, { groupId })
  }
  function closeTab(node: Entry) {
    if (drafts[node.id]) action('close', node)
    else removeTabs([node.id])
  }
  const action: Action = (action, node) => {
    if (action === 'history' && node) {
      if (!ids.includes(node.id) && !drafts[node.id]) {
        changes.record({ label: 'open request from history' })
        setDrafts((old) => ({ ...old, [node.id]: node }))
      }
      open(node.id)
      return
    }
    if (action === 'clear') {
      setHistory([])
      return
    }
    if (action === 'activate') {
      setEnv(node?.id || '')
      close()
      return
    }
    if (action === 'scratch') return newTab()
    if (action === 'duplicate' || action === 'up' || action === 'down') {
      void organize(action, node!)
      return
    }
    const group =
      action === 'move'
        ? pick(ws, node!.id)?.parents.at(-1)
        : node?.item
          ? node
          : parents.at(-1) || (info?.node.item ? info.node : folders[0]?.node)
    setParent(group?.id || '')
    setMissingName(false)
    setName(
      action === 'rename'
        ? node!.name
        : action === 'request'
          ? node?.request
            ? node.name
            : 'New Request'
          : '',
    )
    setTarget(node)
    dialogSet(action)
  }
  async function persist(next: Workspace, change: Change) {
    const updated = await changes.write(next)
    if (updated.revision !== currentWs.current.revision || (change.save && drafts[change.save]))
      changes.record(change, true)
    currentWs.current = updated
    setWs(updated)
  }
  const moved = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    if (!moved.current) return
    const selector = '.tree[data-tree-id="' + CSS.escape(moved.current) + '"]'
    document.querySelector(selector)?.scrollIntoView({ block: 'nearest' })
    moved.current = undefined
  }, [ws])
  async function moveInTree(drop: TreeDrop) {
    try {
      const next = structuredClone(currentWs.current)
      const path = moveTreeItem(next.collections, drop)
      if (!path) return
      await persist(next, { label: 'move ' + pick(ws, drop.source)!.node.name })
      moved.current = drop.source
      if (path.length && !filteringCollections && collectionView !== 'folders') reveal(path)
    } catch (error) {
      message(String(error))
    }
  }
  async function organize(kind: string, node: Entry) {
    try {
      const next = structuredClone(ws)
      const found = pick(next, node.id)!
      const list = found.parents.at(-1)?.item || (node.values ? next.environments : next.collections)
      const idx = list.indexOf(found.node)
      if (kind === 'duplicate') {
        const copy = clone(node)
        copy.name += ' Copy'
        list.splice(idx + 1, 0, copy)
      } else {
        const dest = idx + (kind === 'up' ? -1 : 1)
        if (dest < 0 || dest >= list.length) return
        list.splice(idx, 1)
        list.splice(dest, 0, found.node)
      }
      await persist(next, { label: (kind === 'duplicate' ? 'duplicate ' : 'move ') + node.name })
    } catch (e) {
      message(String(e))
    }
  }
  async function save(as = false) {
    if (!entry) return
    if (as || !info) {
      action('request', entry)
      return
    }
    if (saving.current) return
    saving.current = entry.id
    keepOpen(entry.id)
    try {
      const next = structuredClone(ws)
      const saved = pick(next, entry.id)!.node
      Object.assign(saved, { ...entry, item: saved.item })
      await persist(next, { label: 'save ' + entry.name, save: entry.id, scope: entry.id })
      variables.current.delete(entry.id)
      message('Saved to local files')
    } catch (e) {
      message(String(e))
    } finally {
      saving.current = null
      // Edits made during the write must be compared to the version that actually landed.
      const saved = pick(currentWs.current, entry.id)?.node
      setDrafts((old) =>
        saved && old[entry.id] && sameEntry(old[entry.id], saved) ? without(old, [entry.id]) : old,
      )
    }
  }
  const captureOrigin = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (dialog === 'capture') return
    const origin = captureOrigin.current
    captureOrigin.current = null
    if (!dialog && origin?.isConnected && document.activeElement === document.body)
      origin.focus({ preventScroll: true })
  }, [dialog])
  function capture(source: PickSource) {
    if (dialog === 'capture' && !source.line && !source.header && !source.rule) return close()
    captureOrigin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setCaptureLine(source.line)
    setCaptureSource((previous) => ({ ...source, id: previous.id + 1 }))
    dialogSet('capture')
  }
  async function saveCapture(rule: Capture, value: string | undefined, refresh: boolean) {
    const { key, scope } = rule
    const local = scope === 'environment'
    if (value !== undefined && local && (!environment || drafts[environment.id]))
      throw Error('Save the pending environment edits before capturing a value.')
    const rows = [...((local ? environment?.values : collectionRows) ?? [])]
    if (value !== undefined) {
      const index = rows.findLastIndex((r) => r.key === key && !r.disabled)
      const dest = index >= 0 ? index : rows.findLastIndex((r) => r.key === key)
      if (dest >= 0) rows[dest] = { ...rows[dest], value, disabled: false }
      else
        rows.push({
          key,
          value,
          ...(/token|password|secret|api[-_]?key/i.test(key) && { type: 'secret' }),
        })
    }
    const captures = [
      ...(entry.captures ?? []).filter(
        (r) => r !== captureSource.rule && (r.key !== key || r.scope !== scope),
      ),
      rule,
    ]
    const draft = !!drafts[active]
    if (refresh) keepOpen(active)
    const captureChange = { label: 'capture variable ' + key, scope: local ? undefined : scopeId }
    if ((local && value !== undefined) || (refresh && !draft)) {
      const next = structuredClone(ws)
      if (local && value !== undefined)
        next.environments.find((n) => n.id === environment!.id)!.values = rows
      if (refresh && !draft) pick(next, active)!.node.captures = captures
      await persist(next, captureChange)
    } else changes.record(captureChange)
    if (!local && value !== undefined) variables.current.set(scopeId, rows)
    const pendingRule = refresh && draft && updateDraft({ ...entry, captures }, info?.node)
    message(
      (value === undefined ? 'Saved rule for {{' : 'Saved {{') +
        key +
        '}}' +
        (pendingRule ? '. Save the request to keep the rule.' : ''),
    )
  }
  async function submit() {
    try {
      if (dialog === 'close') {
        removeTabs([target!.id])
        close()
        return
      }
      const next = structuredClone(ws)
      const title = name.trim()
      const dest = pick(next, parent)?.node
      if (dialog === 'move') {
        const source = target!.id
        if (pick(next, source)!.parents.at(-1) !== dest) {
          const path = moveTreeItem(
            next.collections,
            parent ? { source, target: parent, position: 'inside' } : { source, position: 'root' },
          )
          if (!path) throw Error('Choose a different destination')
          await persist(next, { label: 'move ' + target!.name })
          moved.current = source
          reveal(path)
        }
      } else if (dialog === 'delete') {
        const found = pick(next, target!.id)!
        const list =
          found.parents.at(-1)?.item || (target!.values ? next.environments : next.collections)
        list.splice(list.indexOf(found.node), 1)
        await persist(next, { label: 'delete ' + target!.name })
        removeTabs(
          flatten([target!]).map((i) => i.node.id),
          true,
        )
        if (target!.id === env) setEnv('')
      } else if (dialog === 'rename') {
        keepOpen(target!.id)
        const renamed = pick(next, target!.id)!.node
        renamed.name = title
        await persist(next, { label: 'rename ' + target!.name })
        const draft = drafts[renamed.id]
        if (draft) updateDraft({ ...draft, name: title }, renamed)
      } else {
        let n: Entry = { name: title, id: crypto.randomUUID() }
        if (dialog === 'environment') {
          n.values = []
          next.environments.push(n)
        } else if (dialog === 'collection') {
          n.item = []
          next.collections.push(n)
        } else {
          if (!dest?.item) throw Error('Create a collection first.')
          if (dialog === 'folder') n.item = []
          else if (target?.request)
            n = { ...target, name: title, id: ids.includes(target.id) ? n.id : target.id }
          else n = newRequest(title)
          dest.item.push(n)
        }
        await persist(next, { label: 'create ' + n.name })
        if (n.values) {
          setEnv(n.id)
          setSection('Environments')
        } else setSection('Collections')
        setDrafts((old) => without(old, [n.id]))
        const path = pick(next, n.id)!.parents
        open(n.id, { path: n.item ? [...path, n] : path })
      }
      close()
    } catch (e) {
      message(String(e))
    }
  }
  async function importFiles(files: unknown[]) {
    const nodes: Entry[] = await api('import', { files, ids })
    const next = structuredClone(ws)
    for (const n of nodes) (n.values ? next.environments : next.collections).push(n)
    await persist(next, { label: 'import ' + nodes.map((n) => n.name).join(', ') })
    const environment = nodes.find((n) => n.values)
    if (environment) setEnv(environment.id)
    const first = nodes.find((n) => n.item) || nodes[0]
    setSection(first.values ? 'Environments' : 'Collections')
    const firstRequest = flatten([first]).find((i) => i.node.request)
    open(firstRequest?.node.id || first.id, { path: firstRequest?.parents })
    message('Imported ' + nodes.map((n) => n.name).join(', '))
  }
  const execute: Execute = async (input, report, controller) => {
    const { collection, environment } = input
    const vars = variables.current.get(collection.id)
    const snapshots = flatten([collection])
    const done = await run(
      {
        ...input,
        cookies: cookies.current,
        collection: vars ? { ...collection, variable: vars } : collection,
      },
      controller.signal,
      (r) => {
        report(r)
        const { method, url, id, name, code, ms, logs, error } = r
        const snapshot = snapshots.find((n) => n.node.id === id)?.node
        if (snapshot)
          setHistory((old) =>
            [{ method, url, id, name, code, ms, logs, error, snapshot }, ...old].slice(0, 100),
          )
        // Keep resolved request details local to the runner. A summary with
        // missing response data must not replace a complete editor response.
        if (!r.responseHidden && !r.bodyOmitted) {
          const { requestDetails, ...response } = r
          setResults((old) => ({ ...old, [r.id]: response }))
        }
      },
    )
    cookies.current = done.cookies
    // The SDK normalizes the UI's secret type to 'any' after a run.
    const secretKeys = new Set(
      collection.variable?.filter((v) => v.type === 'secret' || v.secret).map((v) => v.key),
    )
    const previous = vars ?? collection.variable ?? []
    const variableChange =
      previous.length !== done.variables.length ||
      previous.some(
        (row, i) =>
          row.key !== done.variables[i].key ||
          row.value !== done.variables[i].value ||
          !!row.disabled !== !!done.variables[i].disabled,
      )
    const update: Change = {
      label: 'update variables from run',
      scope: variableChange ? collection.id : undefined,
    }
    let saved = false
    if (environment) {
      const next = structuredClone(currentWs.current)
      const dest = next.environments.find((n) => n.id === environment.id)
      const normalized = done.values.map((r) => {
        const old = environment.values?.find((v) => v.key === r.key)
        if (old && old.value === r.value && !!old.disabled === !!r.disabled) return old
        return { ...old, ...r, ...(old?.type === 'secret' && { type: 'secret' }) }
      })
      if (dest && JSON.stringify(environment.values) !== JSON.stringify(normalized)) {
        if (JSON.stringify(dest.values) !== JSON.stringify(environment.values))
          throw Error('Environment changed during run. Script updates could not be saved.')
        dest.values = normalized
        await persist(next, update)
        saved = true
      }
    }
    if (variableChange) {
      if (!saved) changes.record(update)
      variables.current.set(
        collection.id,
        done.variables.map((v) => (secretKeys.has(v.key) ? { ...v, type: 'secret' } : v)),
      )
    }
  }
  async function send(download = false) {
    if (busy) {
      control.current?.abort()
      return
    }
    if (!entry?.request?.url.trim()) {
      message('Enter a URL to send a request')
      return
    }
    if (dialog === 'capture') close()
    keepOpen(active)
    const source = parents[0] || { id: 'temp', name: 'Unsaved', item: [entry] }
    const controller = new AbortController()
    control.current = controller
    setSending(download ? 'download' : 'request')
    try {
      await execute(
        { collection: selected(source, new Set([active]), drafts), environment, ...config, download },
        () => {},
        controller,
      )
    } catch (e) {
      message(controller.signal.aborted ? 'Request cancelled' : String(e))
    } finally {
      setSending(undefined)
      control.current = null
    }
  }
  useEffect(() => {
    if (!entry) activate(tabNodes[0]?.id || '')
    if (session) return
    if (active !== 'list-products' || env !== 'development' || !initial.example) return
    const controller = new AbortController()
    run(null, controller.signal, (r) =>
      setResults((old) => (old[r.id] ? old : { ...old, [r.id]: r })),
    ).catch((e) => {
      if (!controller.signal.aborted) message(String(e))
    })
    return () => controller.abort()
  }, [])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || changes.pending === 'restore') return
      if (e.key === 'Escape') {
        if (dialog) {
          e.preventDefault()
          close()
        }
        return
      }
      if (dialog || e.shiftKey || e.metaKey === e.ctrlKey) return
      if (e.altKey) {
        if (footer.current) runFooterShortcut(e, footer.current)
        return
      }
      switch (e.key.toLowerCase()) {
        case 's':
          save()
          break
        case 'k':
          action('search')
          break
        case 'n':
          action('scratch')
          break
        case 'i':
          action('import')
          break
        case 'enter':
          send()
          break
        case ',':
          action('settings')
          break
        default:
          return
      }
      e.preventDefault()
    }
    function undoKeys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey === e.ctrlKey || dialog) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && !(key === 'y' && e.ctrlKey && !e.shiftKey)) return
      const field = e.target
      if (!(field instanceof Element)) return
      // Leave temporary form/search fields and unapplied bulk text to their own editors.
      if (
        field.closest('.bulk, .cm-panels, .tabMenu, .crumbs input, .clearRows') ||
        (field.matches('input,textarea,[contenteditable=true]') &&
          !field.closest('.request, .requestHead'))
      )
        return
      e.preventDefault()
      e.stopPropagation()
      if (!historyBlocked && !changes.pending) changes.step(key === 'z' && !e.shiftKey ? 'undo' : 'redo')
    }
    document.addEventListener('keydown', undoKeys, true)
    // Let editors handle keys first, then claim Postie shortcuts before
    // VS Code's integrated browser forwards unhandled events from window.
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('keydown', keys)
      document.removeEventListener('keydown', undoKeys, true)
    }
  })
  useEffect(() => {
    if (!inactiveDrafts && !Object.keys(drafts).length) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [drafts, inactiveDrafts])
  useEffect(() => {
    document.title = [entry?.name, workspaceName, 'Postie'].filter(Boolean).join(' • ')
  }, [entry?.name, workspaceName])
  return (
    <div
      className="app"
      data-theme={theme.displayed.id}
      data-mode={theme.displayed.mode}
      data-size={appSize}
      inert={changes.pending === 'restore'}
    >
      <ControlTooltip />
      <header>
        <div className="brand">
          <img src="/postie.svg" />
          Postie
        </div>
        <div className="vr" />
        <button
          className="workspace"
          aria-label={'Switch workspace · ' + workspaceName}
          data-tip={workspaceName}
          {...popup('workspace')}
        >
          <FolderOpen size={16} />
          <span>{workspaceName}</span>
          <ChevronDown size={14} />
        </button>
        <ChangeButtons changes={changes} disabled={historyBlocked} />
        <button className="soft" {...popup('new')}>
          <Plus />
          New
        </button>
        <button
          data-tip="Import"
          aria-keyshortcuts={mod + '+I'}
          className="soft"
          onClick={() => action('import')}
        >
          <ArrowDownToLine />
          Import
        </button>
        <div className="spacer" />
        <button className="search" {...popup('search')}>
          <Search />
          Search Postie
          <div className="spacer" />
          <kbd>{cmd} K</kbd>
        </button>
        <div className="spacer" />
        <button className="runner" onClick={() => action('run')}>
          <Play size={15} />
          Runner
        </button>
        <div className="vr" />
        <ThemeButtons theme={theme} trigger={popup('themes')} />
        <button data-tip="" aria-label="Settings" aria-keyshortcuts={mod + '+,'} {...popup('settings')}>
          <Settings size={16} />
        </button>
      </header>
      <div
        className="layout"
        data-sidebar={sidebarMode}
        style={{ '--side': width / 16 + 'rem' } as React.CSSProperties}
      >
        <Sidebar
          section={section}
          setSection={(s) => {
            setSection(s)
            if (s !== section) setStatusFilters([])
            setSidebarMode(s === section && sidebar ? 'rail' : 'full')
          }}
          current={active}
          tabs={shownTabs}
          unsaved={new Set(Object.keys(drafts))}
          roots={displayed}
          open={(id, browse) => {
            if (!browse) keepOpen(id)
            open(id, { browse })
          }}
          action={action}
          more={popup('more')}
          move={moveInTree}
          env={env}
          history={history}
          expanded={visibleBranches}
          showTreeLines={showTreeLines}
          toggle={toggleBranch}
          foldersOnly={section === 'Collections' && collectionView === 'folders'}
          filter={sidebarFilter}
          setFilter={setSidebarFilter}
          statusFilters={statusFilters}
          setStatusFilters={setStatusFilters}
        />
        {sidebar && (
          <div
            className="sideHandle"
            data-tip="Drag to resize the sidebar"
            onPointerDown={(e) => {
              const panel = e.currentTarget.parentElement!.querySelector('aside')!
              sidebarOffset.current = e.clientX - panel.getBoundingClientRect().width
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
                setWidth(Math.max(200, Math.min(420, (e.clientX - sidebarOffset.current) / scale)))
              }
            }}
          />
        )}
        <main>
          <div className="tabstrip" ref={tabStrip}>
            <OpenTabs
              entries={tabNodes}
              collections={ws.collections}
              active={active}
              drafts={drafts}
              open={open}
              close={closeTab}
              key={grouping}
              state={shownTabs}
              auto={
                grouping === 'custom'
                  ? undefined
                  : {
                      restore: () => changeGrouping('custom'),
                      toggle: (group) =>
                        setExpandedGroups((old) =>
                          group.collapsed ? [...old, group.id] : old.filter((key) => key !== group.id),
                        ),
                    }
              }
              pin={pinTab}
              setState={(next) => setTabState(retainPreview(next, tabState.previewId))}
              tabBehavior={tabBehavior}
              newTab={newTab}
              closeTabs={removeTabs}
            />
            <button
              data-tip=""
              aria-label="New request"
              aria-keyshortcuts={mod + '+N'}
              onClick={() => action('scratch')}
            >
              <Plus size={18} />
            </button>
            <div className="spacer" />
            <div className="environment">
              <button {...popup('env')}>
                <Layers size={16} />
                <span>{environment?.name || 'No environment'}</span>
                <ChevronDown size={14} />
              </button>
              <button data-tip="" aria-label="Environment quick look" {...popup('peek')}>
                <Eye size={17} />
              </button>
            </div>
          </div>
          {entry ? (
            <VariableProvider
              enabled={autocomplete}
              dynamic={initial.dynamicVariables}
              origin={initial.origin}
              environment={environment?.values}
              collection={collectionRows}
            >
              <Editor
                key={active}
                requestView={requestView}
                layout={layout}
                entry={entry}
                savedParams={info?.node.params}
                parents={parents}
                open={open}
                save={save}
                send={send}
                busy={busy}
                code={popup('code')}
                message={message}
                runner={() => action('run', entry.item ? entry : parents[0])}
                settings={popup('requestSettings')}
                capture={
                  results[active]?.code && !results[active]?.filename && !busy
                    ? (rule) => capture({ rule })
                    : undefined
                }
                change={(n) => {
                  if (sameEntry(n, entry)) return
                  changes.record({ label: 'edit ' + entry.name, edit: active })
                  keepOpen(active)
                  updateDraft(n, info?.node)
                }}
              >
                <Response
                  result={results[active]}
                  busy={sending}
                  capture={capture}
                  capturing={dialog === 'capture'}
                  captureLine={dialog === 'capture' ? captureLine : undefined}
                />
              </Editor>
            </VariableProvider>
          ) : (
            <div className="empty">
              <img width={52} src="/postie.svg" />
              <h2>Postie</h2>
              <button className="solid" onClick={() => action('scratch')}>
                <Plus /> New request
              </button>
              <button onClick={() => action('import')}>Import collection</button>
            </div>
          )}
          {dialog === 'capture' && entry && results[active] && (
            <CaptureForm
              key={captureSource.id}
              highlight={setCaptureLine}
              result={results[active]}
              pick={captureSource}
              environment={environment}
              collection={collectionRows ?? []}
              rules={entry.captures}
              draft={!!drafts[active]}
              close={close}
              save={saveCapture}
            />
          )}
        </main>
      </div>
      {consoleOpen && (
        <ConsolePanel
          tabStrip={tabStrip}
          height={consoleHeight}
          resize={setConsoleHeight}
          close={() => showConsole(false)}
          clear={() => setHistory([])}
        >
          {history.map((r, i) => (
            <pre key={i}>
              {r.method} {r.url} · {r.code} {r.ms} ms{'\n'}
              {[...r.logs, r.error].filter(Boolean).join('\n')}
            </pre>
          ))}
          {!history.length && <p>Send a request to view logs.</p>}
        </ConsolePanel>
      )}
      <footer ref={footer}>
        <SidebarButton mode={sidebarMode} change={setSidebarMode} />
        <SidebarControls
          tabs={sidebar ? tabBehavior : undefined}
          grouping={grouping}
          changeGrouping={changeGrouping}
          view={sidebar && section === 'Collections' ? collectionView : undefined}
          filtered={filteringCollections}
          change={changeCollectionView}
        />
        <div className="vr" />
        <FooterButton
          shortcut="console"
          label={consoleOpen ? 'Hide console' : 'Show console'}
          expanded={consoleOpen}
          active={consoleOpen}
          onClick={() => showConsole(!consoleOpen)}
        >
          <SquareTerminal size={16} />
        </FooterButton>
        <div className="spacer" />
        <SplitControls layout={layout} manual={split.manual} toggleLayout={toggleLayout} />
        <div className="vr" />
        <FooterButton shortcut="workspace" label="Local only" {...popup('local')}>
          <HardDrive size={16} className="localStatus" />
        </FooterButton>
        <div className="vr" />
        <FooterButton shortcut="shortcuts" label="Keyboard shortcuts" {...popup('shortcuts')}>
          <Keyboard size={16} />
        </FooterButton>
        <FooterButton
          shortcut="size"
          label={'App size · ' + appSize}
          active={appSize !== 'Medium'}
          onClick={() =>
            setAppSize(appSize === 'Medium' ? 'Large' : appSize === 'Large' ? 'Small' : 'Medium')
          }
        >
          <ALargeSmall size={17} />
        </FooterButton>
      </footer>
      {dialog && dialog !== 'capture' && (
        <Modal name={dialog} title={labels[dialog]} close={close} wide={dialog === 'run'}>
          {dialog === 'import' ? (
            <Importer importFiles={importFiles} />
          ) : dialog === 'search' ? (
            <SearchBox items={items} open={open} />
          ) : dialog === 'run' ? (
            <Runner
              ws={ws}
              group={target && folders.find(({ node }) => node.id === target.id)}
              env={env}
              drafts={drafts}
              config={config}
              execute={execute}
              running={setRunning}
            />
          ) : ['new', 'more'].includes(dialog) ? (
            <div className="choices">
              {dialog === 'more' && section === 'Collections' && (
                <KeepTabsOption mode={tabBehavior} dismiss={close} />
              )}
              <button onClick={() => action('scratch')}>
                <Globe />
                HTTP request
              </button>
              <button onClick={() => action('collection')}>
                <Box />
                Collection
              </button>
              <button disabled={!folders.length} onClick={() => action('folder')}>
                <Folder />
                Folder
              </button>
              <button onClick={() => action('environment')}>
                <Layers />
                Environment
              </button>
              {dialog === 'more' && (
                <button onClick={() => action('import')}>
                  <ArrowDownToLine />
                  Import
                </button>
              )}
              {dialog === 'more' && section === 'Collections' && (
                <button
                  onClick={() => {
                    changeCollectionView('collections')
                    close()
                  }}
                >
                  <ChevronsDownUp />
                  Collapse all
                </button>
              )}
            </div>
          ) : dialog === 'shortcuts' ? (
            <div className="form shortcutList">
              <strong>General</strong>
              {shortcuts.map(([label, key]) => (
                <div className="shortcut" key={key}>
                  {label}
                  <kbd>
                    {cmd} {key}
                  </kbd>
                </div>
              ))}
              <strong>Footer</strong>
              {Object.values(footerShortcuts).map(({ label, keys }) => (
                <div className="shortcut" key={keys}>
                  {label}
                  <kbd>{keys}</kbd>
                </div>
              ))}
            </div>
          ) : dialog === 'env' ? (
            <div className="choices">
              {[{ id: '', name: 'No environment' }, ...ws.environments].map((n) => (
                <button key={n.id} aria-current={env === n.id} onClick={() => action('activate', n)}>
                  <Layers />
                  <span>{n.name}</span>
                  {env === n.id && <Check className="blue" />}
                </button>
              ))}
              <button onClick={() => action('environment')}>
                <Plus />
                New environment
              </button>
            </div>
          ) : dialog === 'peek' ? (
            <div className="form">
              <strong>
                <Layers size={15} />
                {environment?.name || 'No environment'}
              </strong>
              {!!environment && !environment.values?.length && <p>No variables in this environment.</p>}
              <div className="scroll">
                {environment?.values?.map((r, i) => (
                  <div className={'shortcut' + (r.disabled ? ' disabled' : '')} key={i}>
                    <span>{r.key}</span>
                    <code>{r.type === 'secret' || r.secret ? '••••••' : r.value}</code>
                  </div>
                ))}
              </div>
              {environment ? (
                <button className="soft" onClick={() => open(environment.id)}>
                  Edit environment
                </button>
              ) : (
                <button onClick={() => action('env')}>Select environment</button>
              )}
            </div>
          ) : dialog === 'workspace' || dialog === 'local' ? (
            <WorkspacePicker
              workspace={ws}
              name={workspaceName}
              busy={busy || running || !!changes.pending}
              close={close}
              rename={renameWorkspace}
              switchTo={(next) =>
                switchTo(next, {
                  ws,
                  drafts,
                  tabs: tabState,
                  active,
                  history,
                  results,
                  cookies: cookies.current,
                  variables: variables.current,
                  stacks: changes.stacks,
                })
              }
            />
          ) : dialog === 'themes' ? (
            <ThemePicker theme={theme} close={close} />
          ) : dialog === 'settings' || dialog === 'requestSettings' ? (
            <div className="form">
              {dialog === 'settings' && (
                <button className="soft themeSetting" onClick={() => dialogSet('themes')}>
                  Color theme
                  <span>{theme.current.name}</span>
                  <ChevronDown size={14} />
                </button>
              )}
              <TimeoutField
                value={config.timeout}
                save={(timeout) => setConfig({ ...config, timeout })}
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={config.redirects}
                  onChange={() => setConfig({ ...config, redirects: !config.redirects })}
                />
                Automatically follow redirects
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={autocomplete}
                  onChange={() => setAutocomplete(!autocomplete)}
                />
                Variable autocomplete
              </label>
              <label className="check">
                <input type="checkbox" checked={sideBySide} onChange={toggleLayout} />
                Two-pane view (side by side)
              </label>
              <label className="check">
                <input type="checkbox" checked={keepTabsOpen} onChange={tabBehavior.toggle} />
                Keep tabs open when browsing Collections
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={showTreeLines}
                  onChange={(event) => setShowTreeLines(event.target.checked)}
                />
                Show tree lines in Collections
              </label>
              <button
                className="soft"
                onClick={() => {
                  cookies.current = undefined
                  message('Session cookies cleared')
                }}
              >
                Clear session cookies
              </button>
              <button className="soft" onClick={() => action('local')}>
                Workspace details
              </button>
            </div>
          ) : dialog === 'export' && target ? (
            <div className="form">
              <strong>{target.name}</strong>
              <p>
                {target.values
                  ? 'The environment file includes all saved values, including secrets in plaintext. Keep it out of Git.'
                  : 'Download a Newman-compatible v2.1 collection with its folders, requests and scripts. Export environments separately.'}
              </p>
              <p>Only saved changes are included.</p>
              <button
                className="solid"
                onClick={async () => {
                  try {
                    const { filename, data } = await api('export', {
                      workspaceId: ws.workspaceId,
                      id: target.id,
                      environment: !!target.values,
                      revision: ws.revision,
                    })
                    download(filename, JSON.stringify(data, null, 2) + '\n')
                    close()
                  } catch (error) {
                    message((error as Error).message)
                  }
                }}
              >
                <ArrowDownToLine />
                Download JSON
              </button>
            </div>
          ) : dialog === 'code' && entry?.request ? (
            <CodeSnippet entry={entry} environment={environment} origin={initial.origin} />
          ) : (
            <form
              noValidate
              autoComplete="off"
              className="form"
              onSubmit={(e) => {
                e.preventDefault()
                if (!['close', 'delete', 'move'].includes(dialog) && !name.trim()) {
                  setMissingName(true)
                  e.currentTarget.querySelector('input')?.focus()
                  return
                }
                submit()
              }}
            >
              {dialog === 'move' ? (
                <label>
                  Move {target?.name} to
                  <Dropdown
                    label={'Move ' + target?.name + ' to'}
                    value={parent}
                    change={setParent}
                    options={[
                      ...(target?.item ? [['', 'Top level'] as [string, string]] : []),
                      ...folders
                        .filter((i) => ![...i.parents, i.node].some((n) => n.id === target?.id))
                        .map(folderOption),
                    ]}
                  />
                  {target?.item && (
                    <small>
                      {parent
                        ? 'This will be a folder in the destination collection.'
                        : 'This will be a standalone collection.'}
                    </small>
                  )}
                </label>
              ) : dialog === 'delete' || dialog === 'close' ? (
                <p>
                  {dialog === 'close' ? 'Discard changes to ' : 'Delete '}
                  {target?.name}
                  {target?.item ? ' and all its contents' : ''}?
                </p>
              ) : (
                <>
                  <label>
                    Name
                    <input
                      autoFocus
                      aria-label="Name"
                      required
                      aria-invalid={missingName}
                      aria-describedby={missingName ? 'name-error' : undefined}
                      value={name}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        setName(e.target.value)
                        setMissingName(false)
                      }}
                    />
                    {missingName && (
                      <small className="fieldError" id="name-error" role="alert">
                        Enter a name.
                      </small>
                    )}
                  </label>
                  {['folder', 'request'].includes(dialog) && (
                    <label>
                      Save to
                      <Dropdown
                        label="Save to"
                        value={parent}
                        change={setParent}
                        options={folders.map(folderOption)}
                      />
                    </label>
                  )}
                </>
              )}
              <div className="buttons">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                {dialog === 'request' && !parent ? (
                  <button type="button" className="solid" onClick={() => action('collection')}>
                    New collection
                  </button>
                ) : (
                  <button className="solid" type="submit">
                    {dialog === 'delete' ? 'Delete' : dialog === 'close' ? 'Discard' : 'Save'}
                  </button>
                )}
              </div>
            </form>
          )}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status" onClick={() => notify('')}>
          {toast}
        </div>
      )}
    </div>
  )
}

function WorkspaceHost({ initial }: { initial: Workspace }) {
  const sessions = useRef(new Map<string, Session>())
  const [current, setCurrent] = useState<{ workspace: Workspace; session?: Session }>({
    workspace: initial,
  })
  const id = current.workspace.workspaceId
  useEffect(() => {
    localStorage.setItem('postie.workspace', JSON.stringify(id))
    sessionStorage.setItem('postie.workspace', id)
  }, [id])

  function switchTo(workspace: Workspace, previous: Session) {
    sessions.current.set(previous.ws.workspaceId, previous)
    let session = sessions.current.get(workspace.workspaceId)
    sessions.current.delete(workspace.workspaceId)
    if (session && session.ws.revision !== workspace.revision) {
      // Keep the original revision with dirty drafts so a save cannot overwrite external edits.
      if (Object.keys(session.drafts).length)
        workspace = { ...session.ws, workspaceName: workspace.workspaceName }
      else session = undefined
    }
    setCurrent({ workspace, session })
  }
  return (
    <App
      key={id}
      initial={current.workspace}
      session={current.session}
      switchTo={switchTo}
      inactiveDrafts={[...sessions.current.values()].some(
        (session) => Object.keys(session.drafts).length > 0,
      )}
    />
  )
}

const root = createRoot(document.getElementById('root')!)
async function openWorkspace(workspaceId: string) {
  try {
    const ws = await api('load', { workspaceId, restore: true })
    root.render(<WorkspaceHost initial={ws} />)
  } catch (e) {
    root.render(
      <div className="form">
        <p role="alert">Unable to open workspace. {String(e)}</p>
        {workspaceId !== 'default' && (
          <button className="soft" onClick={() => openWorkspace('default')}>
            Open default workspace
          </button>
        )}
      </div>,
    )
  }
}
void openWorkspace(sessionStorage.getItem('postie.workspace') || read('workspace', 'default'))
