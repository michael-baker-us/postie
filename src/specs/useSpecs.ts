import type { SpecFile, SpecResponses, SpecInput } from '../../shared/contracts'
import { useEffect, useEffectEvent, useState } from 'react'
import { tabIds } from '../tabs/tabGroups'
import { useTabViews, type SpecTab } from '../tabs/toolTabs'
import { api } from '../api'
import type { WorkspaceState } from '../workspace/useWorkspace'

export function useSpecs({ ws, navigation, tabs, message, removeTabs }: WorkspaceState) {
  const panels = Object.values(tabs.tools).filter((tab): tab is SpecTab => tab.kind === 'Specs')
  const active = panels.find((tab) => tab.id === tabs.active)
  const [files, setFiles] = useState<SpecFile[]>([])
  const [targets, setTargets] = useTabViews<{ operation?: string; revision: number }>(tabs.tools)
  const [revision, refresh] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const fileFor = (tab: SpecTab) => (tab.file ? files.find((f) => f.file === tab.file) : files[0])
  const current = active && fileFor(active)
  const request = <A extends keyof SpecResponses>(action: A, args?: Omit<SpecInput, 'action'>) =>
    api('specs', { workspaceId: ws.workspaceId, action, ...args })
  const opened = !!panels.length || navigation.section === 'Specs'
  function link(file: string, operation: string) {
    const url = new URL(location.href)
    url.hash = 'spec?' + new URLSearchParams({ workspace: ws.workspaceId, file, operation })
    return url.href
  }
  const follow = useEffectEvent(() => {
    if (!location.hash.startsWith('#spec?')) return
    const params = new URLSearchParams(location.hash.slice(6))
    const file = params.get('file')
    if (!file) return
    if (params.get('workspace') !== ws.workspaceId)
      return message('Switch to the workspace that contains this spec to open the link.')
    history.replaceState(history.state, '', location.pathname + location.search)
    open(file, params.get('operation') || undefined)
  })
  useEffect(() => {
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [ws.workspaceId])
  useEffect(() => {
    if (!opened) return
    let cancelled = false
    setLoading(true)
    setError('')
    request('list')
      .then((list) => {
        if (!cancelled) setFiles(list)
      })
      .catch((err) => {
        if (!cancelled) setError(String(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [opened, revision, ws.workspaceId])
  useEffect(() => {
    for (const tab of panels) {
      const file = fileFor(tab)
      if (!file) continue
      const siblings = files.filter((f) => f.title === file.title && f.file !== file.file)
      const suffix =
        !file.version || siblings.some((f) => f.version === file.version) ? file.file : file.version
      const name = siblings.length ? file.title + ' · ' + suffix : file.title
      if (tab.name !== name || tab.file !== file.file) tabs.putTool({ ...tab, file: file.file, name })
    }
  }, [files, tabs.tools])
  function browse(file: string, preview = true, title?: string) {
    const tab = panels.find((t) => t.file === file) ?? {
      id: crypto.randomUUID(),
      kind: 'Specs',
      file,
      name: title || files.find((f) => f.file === file)?.title || file,
    }
    tabs.openTool(tab, preview)
    if (window.innerWidth < 700) navigation.setSidebarMode('hidden')
    return tab
  }
  async function add(source: string) {
    const saved = await request('import', { source })
    setFiles((old) => [saved, ...old.filter((f) => f.file !== saved.file)])
    open(saved.file, undefined, saved.title)
  }
  function open(file: string, endpoint?: string, title?: string) {
    navigation.setSidebarFilter('')
    navigation.setSidebarMode(window.innerWidth < 700 ? 'hidden' : 'full')
    const tab = browse(file, false, title)
    if (endpoint || title)
      setTargets((old) => ({
        ...old,
        [tab.id]: { operation: endpoint, revision: (old[tab.id]?.revision ?? 0) + 1 },
      }))
  }
  async function remove(file: string, source: string) {
    try {
      await request('delete', { file, source })
      const remaining = files.filter((f) => f.file !== file)
      setFiles(remaining)
      const tab = panels.find((t) => t.file === file)
      if (tab) {
        if (panels.length === 1 && remaining.length && !tabIds(tabs.tabState.pinned).includes(tab.id)) {
          tabs.putTool({ ...tab, file: remaining[0].file, name: remaining[0].title })
          setTargets((old) => ({ ...old, [tab.id]: { revision: 0 } }))
        } else removeTabs([tab.id])
      }
      message('Spec removed. Saved collections are unchanged.')
    } catch (e) {
      message(String(e))
    }
  }
  const reload = () => refresh((v) => v + 1)
  function forTab(tab: SpecTab) {
    const current = fileFor(tab)
    return {
      current,
      link,
      loading,
      error,
      remove,
      reload,
      missing: !!tab.file && !current,
      operation: targets[tab.id]?.operation,
      revision: [revision, targets[tab.id]?.revision],
      read: (file: string) => request('read', { file }),
    }
  }
  return { visible: !!active, panels, forTab, open, files, current, loading, error, add, browse, reload }
}
export type SpecsState = ReturnType<typeof useSpecs>
export type SpecPanel = ReturnType<SpecsState['forTab']>
