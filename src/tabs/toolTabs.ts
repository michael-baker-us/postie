import { useEffect, useState } from 'react'
import { read, useStoredState } from '../preferences'

export type RunnerTab = {
  id: string
  name: string
  kind: 'Runner'
  profileId?: string
  groupId?: string
}
export type SpecTab = { id: string; name: string; kind: 'Specs'; file: string }
export type ToolTab = RunnerTab | SpecTab
export type ToolTabs = Record<string, ToolTab>

// Persist the references needed to reopen a tab, never its results, file data or spec body.
export function useToolTabs(pref: (key: string) => string, root: string, initial?: ToolTabs) {
  const [tools, setTools] = useStoredState<ToolTabs>(pref('toolTabs'), () => {
    const saved = initial ?? read<ToolTabs | null>(pref('toolTabs'), null)
    if (saved) return saved
    const previous = read<string>(pref('activeToolTab'), '')
    const opened = read(pref('openTools'), {
      Runner: previous === 'Runner',
      Specs: previous === 'Specs',
    })
    const tabs: ToolTabs = {}
    function add(tab: ToolTab) {
      tabs[tab.id] = tab
    }
    if (opened.Runner) add({ kind: 'Runner', id: crypto.randomUUID(), name: 'New configuration' })
    if (opened.Specs)
      add({ kind: 'Specs', id: crypto.randomUUID(), name: 'Specs', file: read('specFile.' + root, '') })
    return tabs
  })
  function putTool(tab: ToolTab) {
    setTools((old) => ({ ...old, [tab.id]: tab }))
  }
  function removeTools(ids: string[]) {
    if (!ids.some((id) => tools[id])) return
    setTools((old) => {
      const next = { ...old }
      for (const id of ids) delete next[id]
      return next
    })
  }
  return { tools, putTool, removeTools }
}

// Drop transient state as soon as its tab is closed, including bulk close.
export function useTabViews<T>(tools: ToolTabs) {
  const [views, setViews] = useState<Record<string, T>>({})
  useEffect(() => {
    setViews((old) => {
      const closed = Object.keys(old).filter((id) => !tools[id])
      if (!closed.length) return old
      const next = { ...old }
      for (const id of closed) delete next[id]
      return next
    })
  }, [tools])
  return [views, setViews] as const
}
