import { useEffect, useEffectEvent, useState } from 'react'
import { useLocal } from '../preferences'
import { api } from '../api'
import type { WorkspaceState } from '../workspace/useWorkspace'

export type SpecFile = { file: string; title: string; version: string; format: string; error?: string }

export function useSpecs({ ws, navigation, message }: WorkspaceState, close: () => void) {
  const visible = navigation.activeTool === 'Specs'
  const [files, setFiles] = useState<SpecFile[]>([])
  const [selection, select] = useLocal('specFile.' + ws.root, '')
  const [operation, setOperation] = useState<string>()
  const [revision, refresh] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const current = selection ? files.find((f) => f.file === selection) : files[0]
  const request = (action: string, args?: object) =>
    api('specs', { workspaceId: ws.workspaceId, action, ...args })
  const opened = navigation.specTab || navigation.section === 'Specs'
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
  function browse(file: string) {
    activate()
    setOperation(undefined)
    select(file)
    if (window.innerWidth < 700) navigation.setSidebarMode('hidden')
  }
  async function add(source: string) {
    const saved: SpecFile = await request('import', { source })
    open(saved.file)
  }
  function activate() {
    close()
    navigation.openTool('Specs')
  }
  function open(file: string, endpoint?: string) {
    activate()
    setLoading(true)
    navigation.setSidebarFilter('')
    navigation.setSidebarMode(window.innerWidth < 700 ? 'hidden' : 'full')
    setOperation(endpoint)
    select(file)
    refresh((v) => v + 1)
  }
  async function remove(file: string, source: string) {
    try {
      await request('delete', { file, source })
      select('')
      setFiles((old) => old.filter((f) => f.file !== file))
      message('Spec removed. Saved collections are unchanged.')
    } catch (e) {
      message(String(e))
    }
  }
  return {
    visible,
    link,
    activate,
    open,
    operation,
    files,
    current,
    missing: !!selection && !current,
    loading,
    error,
    add,
    remove,
    browse,
    revision,
    read: (file: string) => request('read', { file }),
    reload: () => refresh((v) => v + 1),
    dismiss: navigation.closeSpecs,
  }
}
export type SpecsState = ReturnType<typeof useSpecs>
