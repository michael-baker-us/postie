import { useEffect, useState } from 'react'
import { api } from '../api'
import type { WorkspaceState } from '../workspace/useWorkspace'

export type SpecFile = { file: string; title: string; version: string; format: string; error?: string }

export function useSpecs({ ws, navigation, message }: WorkspaceState, close: () => void) {
  const visible = navigation.section === 'Specs'
  const [files, setFiles] = useState<SpecFile[]>([])
  const [selection, select] = useState('')
  const [operation, setOperation] = useState<string>()
  const [revision, refresh] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const current = files.find((f) => f.file === selection) ?? files[0]
  const request = (action: string, args?: object) =>
    api('specs', { workspaceId: ws.workspaceId, action, ...args })
  const opened = !!navigation.specTab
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
    setOperation(undefined)
    select(file)
    if (window.innerWidth < 700) navigation.setSidebarMode('hidden')
  }
  async function add(source: string) {
    const saved: SpecFile = await request('import', { source })
    open(saved.file)
  }
  function open(file: string, endpoint?: string) {
    close()
    navigation.setSection('Specs')
    navigation.setSidebarFilter('')
    navigation.setSidebarMode(window.innerWidth < 700 ? 'hidden' : 'full')
    setOperation(endpoint)
    select(file)
    refresh((v) => v + 1)
  }
  async function remove(file: string, source: string) {
    try {
      await request('delete', { file, source })
      setFiles((old) => old.filter((f) => f.file !== file))
      message('Spec removed. Saved collections are unchanged.')
    } catch (e) {
      message(String(e))
    }
  }
  return {
    visible,
    open,
    operation,
    files,
    current,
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
