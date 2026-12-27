import { useRef, useState } from 'react'
import type { Entry } from '../model'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { Profile } from './profiles'
import { useProfiles } from './useProfiles'

type Target = { profile?: Profile; group?: Entry; start?: number; history?: boolean }

export function useRunner({ ws, navigation, message }: WorkspaceState, close: () => void) {
  const library = useProfiles(ws, !!navigation.runnerTab)
  const saveButton = useRef<HTMLButtonElement>(null)
  const runButton = useRef<HTMLButtonElement>(null)
  const [running, setRunning] = useState(false)
  const [session, setSession] = useState(0)
  const [groupId, setGroupId] = useState<string>()
  const [showHistory, setShowHistory] = useState(false)
  const [start, setStart] = useState<number>()
  const locked = running || library.saving

  function choose(profile?: Profile, target?: Target) {
    if (locked) return
    library.choose(profile)
    setGroupId(target?.group?.id)
    setShowHistory(!!target?.history || target?.start != null)
    setStart(target?.start)
    setSession((value) => value + 1)
  }
  function activate(fromRail = false) {
    close()
    if (fromRail) navigation.selectSection('Runner')
    else navigation.setSection('Runner')
  }
  function open(target?: Target) {
    activate()
    navigation.setSidebarMode(window.innerWidth < 700 ? 'hidden' : 'full')
    if (!target) return
    if (locked)
      return message('Wait for the current run or save to finish before switching configurations.')
    navigation.setSidebarFilter('')
    choose(target.profile, target)
  }
  function browse(profile: Profile, history = false) {
    if (locked) return
    if (window.innerWidth < 700) navigation.setSidebarMode('hidden')
    if (profile.id === library.current?.id) {
      // The current session may have edits or an attached data file.
      setStart(undefined)
      setShowHistory(history)
    } else choose(profile, { history })
  }
  function dismiss() {
    if (locked) return
    navigation.closeRunner()
    choose()
  }
  return {
    ...library,
    visible: navigation.runnerTab === 'active',
    saveButton,
    runButton,
    running,
    setRunning,
    locked,
    session,
    groupId,
    start,
    showHistory,
    setShowHistory,
    choose,
    activate,
    open,
    browse,
    dismiss,
    async remove() {
      await library.remove()
      choose()
    },
  }
}
export type RunnerState = ReturnType<typeof useRunner>
