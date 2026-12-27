import { useEffect, useLayoutEffect, useState } from 'react'
import type { AppSettings } from '../app/useSettings'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import type { Destination } from './query'

// A selection can arrive after switching workspaces. Resolve it against the mounted
// editor and use the same actions as the sidebar. Search never sends a request.
export function useSearchTarget(
  workspace: WorkspaceState,
  actions: WorkspaceActions,
  settings: AppSettings,
  initial?: Destination,
) {
  const [target, setTarget] = useState<Destination>()
  const { tabs, navigation } = workspace
  const { action, dialogSet, dialog, close } = actions
  function select(next: Destination) {
    setTarget(next)
    if (next.kind === 'spec') return actions.specs.open(next.file, next.operation)
    if (next.kind === 'runner') return actions.runner.open(next)
    if (next.kind === 'panel') return dialogSet(next.name)
    if (next.kind === 'console') {
      settings.showConsole(true)
      return close()
    }
    if (next.kind === 'history') {
      navigation.setSection('History')
      navigation.setSidebarMode('full')
      navigation.setSidebarFilter('')
      return action('history', next.line.snapshot)
    }
    if (next.kind === 'entry' || next.kind === 'response') {
      const info = workspace.items.find((i) => i.node.id === next.id)
      if (info || navigation.section === 'Runner' || navigation.section === 'Specs')
        navigation.setSection(info?.node.values ? 'Environments' : 'Collections')
      if (window.innerWidth < 700) navigation.setSidebarMode('hidden')
      const pane = next.kind === 'response' ? 'response' : 'request'
      if (settings.layout.position.hidden === pane) settings.layout.change({ size: 50 })
      if (!info && next.kind === 'response' && next.snapshot) action('history', next.snapshot)
      else tabs.open(next.id)
    }
  }
  useEffect(() => {
    if (initial) select(initial)
  }, [])
  useLayoutEffect(() => {
    if (!target) return
    if (target.kind === 'console' || target.kind === 'history') {
      const index = workspace.history.indexOf(target.line)
      const selector = target.kind === 'console' ? '#console-logs pre' : 'aside .history'
      const row = document.querySelectorAll<HTMLElement>(selector)[index]
      row?.scrollIntoView({ block: 'center' })
      row?.animate?.([{ backgroundColor: 'var(--selected)' }, { backgroundColor: 'transparent' }], 2400)
    }
    setTarget(undefined)
  }, [target, dialog])
  return { target, select }
}
export type SearchNavigation = ReturnType<typeof useSearchTarget>
