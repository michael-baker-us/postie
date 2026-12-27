import { useEffect, useRef, useState } from 'react'
import type { Entry } from '../model'
import { tabIds } from '../tabs/tabGroups'
import { useTabViews, type RunnerTab } from '../tabs/toolTabs'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { Profile, Plan } from './profiles'
import { useProfiles } from './useProfiles'

type Target = { profile?: Profile; group?: Entry; start?: number; history?: boolean }
type View = { history?: boolean; start?: number; report?: boolean; dirty?: boolean; reset?: number }

export function useRunner({ ws, navigation, tabs, message, removeTabs }: WorkspaceState) {
  const panels = Object.values(tabs.tools).filter((tab): tab is RunnerTab => tab.kind === 'Runner')
  const active = panels.find((tab) => tab.id === tabs.active)
  const library = useProfiles(ws, !!panels.length || navigation.section === 'Runner')
  const pinned = tabIds(tabs.tabState.pinned)
  useEffect(() => {
    for (const tab of panels) {
      const profile = library.profiles.find((p) => p.id === tab.profileId)
      if (profile && tab.name !== profile.name) tabs.putTool({ ...tab, name: profile.name })
    }
  }, [library.profiles, tabs.tools])
  const saveButton = useRef<HTMLButtonElement>(null)
  const runButton = useRef<HTMLButtonElement>(null)
  const [runningId, setRunningId] = useState<string>()
  const [views, setViews] = useTabViews<View>(tabs.tools)
  function update(id: string, change: View) {
    setViews((old) => ({ ...old, [id]: { ...old[id], ...change } }))
  }
  const locked = (id: string) => id === runningId || id === library.savingId
  function nextName(base = 'New configuration') {
    let name = base
    for (let i = 2; panels.some((tab) => tab.name === name); i++) name = base + ' ' + i
    return name
  }
  function browse(
    profile: Profile,
    { preview, history, start }: { preview?: boolean; history?: boolean; start?: number } = {},
  ) {
    const tab = panels.find((t) => t.profileId === profile.id) ?? {
      kind: 'Runner',
      id: crypto.randomUUID(),
      profileId: profile.id,
      name: profile.name,
    }
    tabs.openTool(tab, preview)
    if (!locked(tab.id) && (history !== undefined || start !== undefined))
      update(tab.id, { history: history || start != null, start })
    if (window.innerWidth < 700) navigation.setSidebarMode('hidden')
  }
  function open(target?: Target) {
    navigation.setSidebarMode(window.innerWidth < 700 ? 'hidden' : 'full')
    navigation.setSidebarFilter('')
    if (target?.profile)
      return browse(target.profile, { history: target.history, start: target.start, preview: false })
    if (!target && panels.length)
      return tabs.openTool(active ?? panels.find((t) => t.id === tabs.activeRunner) ?? panels[0])
    const group = target?.group
    tabs.openTool({
      kind: 'Runner',
      id: crypto.randomUUID(),
      name: nextName(group && group.name + ' run'),
      groupId: group?.id,
    })
  }
  function forTab(tab: RunnerTab) {
    const { id } = tab
    const view = views[id] ?? {}
    const current = library.profiles.find((p) => p.id === tab.profileId)
    const profile = library.forTab(id, current, !!view.report, (report) => update(id, { report }))
    return {
      ...profile,
      saveButton: active === tab ? saveButton : undefined,
      runButton: active === tab ? runButton : undefined,
      session: view.reset,
      showHistory: !!view.history,
      setShowHistory: (history: boolean) => update(id, { history, start: undefined }),
      start: view.start,
      running: id === runningId,
      setRunning: (running: boolean) => {
        if (running) tabs.keepOpen(id)
        setRunningId(running ? id : undefined)
      },
      setDirty: (dirty: boolean) => {
        if (dirty) tabs.keepOpen(id)
        if (dirty !== !!view.dirty) update(id, { dirty })
      },
      choose: (value?: Profile) => (value ? browse(value) : open({})),
      async save(plan: Plan, name: string, copy: boolean) {
        tabs.keepOpen(id)
        const saved = await profile.save(plan, name, copy)
        tabs.putTool({ kind: 'Runner', id, name: saved.name, profileId: saved.id })
      },
      async remove() {
        tabs.keepOpen(id)
        await profile.remove()
        if (panels.length > 1 || pinned.includes(id)) return removeTabs([id])
        tabs.putTool({ kind: 'Runner', id, name: nextName() })
        update(id, { reset: (view.reset ?? 0) + 1, dirty: false, history: false, report: false })
      },
    }
  }
  function guard(ids: string[]) {
    if (!ids.some(locked)) return true
    message('Wait for the run or save to finish before closing its tab.')
    return false
  }
  return {
    ...library,
    panels,
    forTab,
    views,
    open,
    browse,
    saveButton,
    runButton,
    runningId,
    running: !!runningId,
    locked: !!runningId || !!library.savingId,
    visible: !!active,
    current: library.profiles.find((p) => p.id === active?.profileId),
    isLocked: locked,
    guard,
    active,
    pinned: !!active && pinned.includes(active.id),
  }
}
export type RunnerState = ReturnType<typeof useRunner>
export type RunPanel = ReturnType<RunnerState['forTab']>
