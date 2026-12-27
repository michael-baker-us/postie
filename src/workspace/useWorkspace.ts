import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppProps } from '../app/session'
import type { RequestView } from '../editor/editorTypes'
import { flatten, newRequest, type Entry, type RecordLine, type Row, type Workspace } from '../model'
import { useLocal } from '../preferences'
import { filterTabs, retainPreview, tabIds } from '../tabs/tabGroups'
import { useTabs } from '../tabs/useTabs'
import { restoredTabs, useChangeHistory, type Change } from './changeHistory'
import { sameEntry } from './drafts'
import { useSidebar } from './useSidebar'

export const pick = (ws: Workspace, id: string) =>
  flatten([...ws.collections, ...ws.environments]).find((i) => i.node.id === id)
export const without = (obj: Record<string, Entry>, ids: string[]) =>
  Object.fromEntries(Object.entries(obj).filter(([key]) => !ids.includes(key)))

export function useWorkspace(
  { initial, session, inactiveDrafts }: AppProps,
  close: () => void,
  message: (text: string) => void,
) {
  const [workspaceName, renameWorkspace] = useState(initial.workspaceName)
  const [drafts, setDrafts] = useState<Record<string, Entry>>(session?.drafts ?? {})
  // Retain the existing workspace's preference keys when upgrading.
  const pref = (key: string) =>
    initial.workspaceId === 'default' ? key : 'workspace.' + initial.workspaceId + '.' + key
  const [ws, setWs] = useState(initial)
  const currentWs = useRef(ws)
  const groupList = useMemo(() => flatten(ws.collections), [ws.collections])
  const items = useMemo(() => [...groupList, ...flatten(ws.environments)], [groupList, ws.environments])
  const folders = groupList.filter((i) => i.node.item)

  const navigation = useSidebar(pref, folders, close)
  const { setSection, filteringCollections, collectionView, reveal } = navigation
  const tabs = useTabs(pref, session, drafts, groupList, items, navigation, close, ws.root)
  const { active, activate, tabState, setTabState, open, tabNodes } = tabs
  const requestView = useLocal<RequestView>('requestView', { tab: 'Params', script: 'prerequest' })
  const [env, setEnv] = useLocal(
    pref('environment'),
    initial.environments.find((n) => n.id === 'development')?.id ?? '',
  )
  const environment = ws.environments.find((n) => n.id === env)
  const saving = useRef<string | null>(null)
  const [history, setHistory] = useState<RecordLine[]>(session?.history ?? [])
  const variables = useRef(session?.variables ?? new Map<string, Row[]>())
  const info = items.find((i) => i.node.id === active)
  const draft = drafts[active]
  const historySource = tabs.historyEntries[active]
  const savedEntry = historySource ? { ...historySource, id: active } : info?.node
  const entry = draft && info?.node.item ? { ...draft, item: info.node.item } : draft || savedEntry
  const parents =
    (historySource ? items.find((i) => i.node.id === historySource.id) : info)?.parents ?? []
  const scopeId = parents[0]?.id || 'temp'
  const collectionRows = variables.current.get(scopeId) ?? (drafts[scopeId] || parents[0])?.variable
  const snapshot = {
    ws,
    drafts,
    variables: variables.current,
    tabs: tabState,
    tools: tabs.tools,
    historyEntries: tabs.historyEntries,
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
      const openIds = new Set(tabIds([...restored.tabs.pinned, ...restored.tabs.tabs]))
      const historyEntries = Object.fromEntries(
        Object.entries({ ...tabs.historyEntries, ...next.historyEntries }).filter(([id]) =>
          openIds.has(id),
        ),
      )
      tabs.setHistoryEntries(historyEntries)
      const restoredEntry = pick(next.ws, restored.active)
      const owner = Object.hasOwn(tabs.tools, restored.active)
        ? tabs.tools[restored.active].kind
        : historyEntries[restored.active]
          ? 'History'
          : restoredEntry?.node.values
            ? 'Environments'
            : 'Collections'
      if (restored.active) activate(restored.active, owner)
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
        setSection(owner)
        if (
          owner === 'Collections' &&
          restoredEntry &&
          !filteringCollections &&
          collectionView === 'manual'
        )
          reveal(restoredEntry.parents)
      }
    },
    message,
    session?.stacks,
  )
  function removeTabs(list: string[], deleting = false) {
    if (!deleting && list.some((id) => drafts[id]))
      changes.record({ label: 'discard changes', discarded: list })
    const keep = (id: string) => !list.includes(id)
    const pinned = filterTabs(tabState.pinned, keep)
    const regular = filterTabs(tabState.tabs, keep)
    setTabState(retainPreview({ pinned, tabs: regular }, tabState.previewId))
    if (list.includes(active)) {
      close()
      const next = tabNodes.findLast((node) => keep(node.id))?.id
      if (next) activate(next)
      else activate('', tabs.rail)
    }
    tabs.removeTools(list)
    if (list.some((id) => tabs.historyEntries[id])) tabs.setHistoryEntries((old) => without(old, list))
    setDrafts((old) => without(old, list))
  }
  function updateDraft(next: Entry, saved?: Entry) {
    const clean = saving.current !== next.id && saved && sameEntry(next, saved)
    setDrafts((old) => (clean ? without(old, [next.id]) : { ...old, [next.id]: next }))
    return !clean
  }
  function newTab(groupId?: string, request = newRequest()) {
    changes.record({ label: 'new request' })
    setDrafts((old) => ({ ...old, [request.id]: request }))
    open(request.id, { groupId })
  }
  async function persist(next: Workspace, change: Change) {
    const updated = await changes.write(next)
    if (updated.revision !== currentWs.current.revision || (change.save && drafts[change.save]))
      changes.record(change, true)
    currentWs.current = updated
    setWs(updated)
  }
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

  return {
    ws,
    currentWs,
    workspaceName,
    renameWorkspace,
    env,
    setEnv,
    environment,
    history,
    setHistory,
    variables,
    scopeId,
    collectionRows,
    items,
    folders,
    info,
    entry,
    savedEntry,
    historySource,
    parents,
    drafts,
    setDrafts,
    saving,
    changes,
    persist,
    updateDraft,
    removeTabs,
    newTab,
    tabs,
    requestView,
    navigation,
    message,
  }
}
export type WorkspaceState = ReturnType<typeof useWorkspace>
