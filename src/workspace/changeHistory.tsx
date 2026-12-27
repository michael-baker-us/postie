import { Redo2, Undo2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { api } from '../api'
import type { RequestView } from '../editor/editorTypes'
import { flatten, type Entry, type Row, type Workspace } from '../model'
import {
  filterTabs,
  openTab,
  retainPreview,
  tabIds,
  type TabItem,
  type TabState,
} from '../tabs/tabGroups'
import type { ToolTabs } from '../tabs/toolTabs'
import { mod } from '../ui/ControlTooltip'

type Snapshot = {
  ws: Workspace
  drafts: Record<string, Entry>
  variables: Map<string, Row[]>
  tabs: TabState
  tools: ToolTabs
  historyEntries: Record<string, Entry>
  active: string
  env: string
  view: RequestView
}
export type Change = {
  label: string
  edit?: string
  save?: string
  scope?: string
  discarded?: string[]
}
type Step = Change & { state: Snapshot; disk: boolean }
type Direction = 'undo' | 'redo'
export type ChangeStacks = Record<Direction, Step[]>
const limit = 60

function available(state: Snapshot) {
  return new Set([
    ...flatten([...state.ws.collections, ...state.ws.environments]).map((i) => i.node.id),
    ...Object.keys(state.drafts),
    ...Object.keys(state.historyEntries ?? {}),
  ])
}

// Keep navigation and pin changes made since the edit. Restore missing tabs
// only for returning items (including unsaved tabs that were discarded).
export function restoredTabs(current: Snapshot, target: Snapshot, change: Change) {
  const focus = change.edit ?? change.save
  const targetOpen = new Set(tabIds([...target.tabs.pinned, ...target.tabs.tabs]))
  const discarded = new Set(change.discarded)
  const was = available(current)
  const exists = available(target)
  // Navigation is independent of undo. Preserve currently open tool tabs only.
  for (const id of Object.keys(current.tools ?? {})) {
    was.add(id)
    exists.add(id)
  }
  for (const id of Object.keys(current.historyEntries ?? {})) exists.add(id)
  const keep = (id: string) => exists.has(id) && (!discarded.has(id) || targetOpen.has(id))
  const pinned = filterTabs(current.tabs.pinned, keep)
  const tabs = filterTabs(current.tabs.tabs, keep)
  const open = new Set(tabIds([...pinned, ...tabs]))
  const returning = (id: string) =>
    keep(id) &&
    !open.has(id) &&
    (!was.has(id) || discarded.has(id) || (!!target.drafts[id] && !current.drafts[id]))
  function restoreRow(row: TabItem[], previous: TabItem[]) {
    previous.forEach((item, index) => {
      if (typeof item === 'string') {
        if (returning(item)) row.splice(index, 0, item)
        return
      }
      const missing = item.tabs.filter(returning)
      if (!missing.length) return
      const group = row.find((t) => typeof t !== 'string' && t.id === item.id)
      if (group && typeof group !== 'string') {
        for (const id of missing) group.tabs.splice(item.tabs.indexOf(id), 0, id)
      } else row.splice(index, 0, { ...item, tabs: missing })
    })
  }
  restoreRow(pinned, target.tabs.pinned)
  restoreRow(tabs, target.tabs.tabs)
  let next = retainPreview({ pinned, tabs }, current.tabs.previewId)
  const active =
    focus && keep(focus)
      ? focus
      : returning(target.active) || !keep(current.active)
        ? target.active
        : current.active
  if (active && keep(active)) next = openTab(next, active)
  if (next.previewId && target.drafts[next.previewId]) next = retainPreview(next)
  return {
    tabs: next,
    active: keep(active) ? active : (tabIds([...next.pinned, ...next.tabs]).at(-1) ?? ''),
  }
}

export function useChangeHistory(
  state: Snapshot,
  apply: (next: Snapshot, change: Change) => void,
  message: (text: string) => void,
  savedStacks?: ChangeStacks,
) {
  const current = useRef(state)
  useLayoutEffect(() => {
    current.current = state
  })
  const stacks = useRef<ChangeStacks>(savedStacks ?? { undo: [], redo: [] })
  const typing = useRef<{ field: WeakRef<Element>; time: number } | undefined>(undefined)
  const lock = useRef(false)
  const [pending, setPending] = useState<'save' | 'restore' | null>(null)
  useEffect(() => {
    const split = () => {
      typing.current = undefined
    }
    const beforeInput = (event: InputEvent) => {
      const target = event.target
      if (
        (event.data?.length ?? 0) > 1 ||
        event.inputType === 'insertFromPaste' ||
        (target instanceof HTMLInputElement && target.selectionStart !== target.selectionEnd)
      )
        split()
    }
    document.addEventListener('pointerdown', split, true)
    document.addEventListener('focusout', split, true)
    document.addEventListener('beforeinput', beforeInput, true)
    return () => {
      document.removeEventListener('pointerdown', split, true)
      document.removeEventListener('focusout', split, true)
      document.removeEventListener('beforeinput', beforeInput, true)
    }
  }, [])
  const [, refresh] = useReducer((n) => n + 1, 0)

  // Workspace and draft entries are replaced on edit. Reuse these immutable
  // values instead of copying the collection tree on every keystroke.
  function snapshot() {
    return { ...current.current, variables: new Map(current.current.variables) }
  }

  function record(change: Change, disk = false) {
    const { undo, redo } = stacks.current
    const prior = undo.at(-1)
    const field =
      change.edit &&
      document.activeElement?.closest('input:not([type=checkbox],[type=radio]),textarea,.cm-content')
    const time = performance.now()
    const join =
      field &&
      typing.current?.field.deref() === field &&
      time - typing.current.time < 700 &&
      prior?.edit === change.edit
    typing.current = field ? { field: new WeakRef(field), time } : undefined
    if (join) return
    // Saving directly after typing should undo the edit on disk and in the editor together.
    const combined = change.save && prior?.edit === change.save && !prior.disk
    const before = combined ? undo.pop()!.state : snapshot()
    undo.push({ ...change, disk, state: before })
    if (undo.length > limit) undo.shift()
    redo.length = 0
    refresh()
  }

  async function write(next: Workspace, restoring = false) {
    if (lock.current) throw Error('A workspace save is already in progress.')
    lock.current = true
    setPending(restoring ? 'restore' : 'save')
    try {
      const { revision, sourceFiles } = await api('save', next)
      return { ...next, revision, sourceFiles }
    } finally {
      lock.current = false
      setPending(null)
    }
  }

  async function step(direction: Direction) {
    const from = stacks.current[direction]
    const to = stacks.current[direction === 'undo' ? 'redo' : 'undo']
    const change = from.at(-1)
    if (!change || lock.current) return
    const now = snapshot()
    try {
      // A historical revision cannot authorize a write. Verify against the
      // workspace we last saw, then use the revision returned by the server.
      const ws = change.disk
        ? await write({ ...change.state.ws, revision: now.ws.revision }, true)
        : now.ws
      const next = { ...change.state, ws }
      apply(next, change)
      from.pop()
      to.push({ ...change, state: now })
      typing.current = undefined
      refresh()
      message((direction === 'undo' ? 'Undid ' : 'Redid ') + change.label)
    } catch (error) {
      message(String(error))
    }
  }

  return {
    stacks: stacks.current,
    record,
    write,
    step,
    pending,
    undo: stacks.current.undo.at(-1)?.label,
    redo: stacks.current.redo.at(-1)?.label,
  }
}

export function ChangeButtons({
  changes,
  disabled,
}: {
  changes: ReturnType<typeof useChangeHistory>
  disabled: boolean
}) {
  return (
    <div className="changeButtons" role="group" aria-label="Edit history">
      {(['undo', 'redo'] as const).map((direction) => {
        const undo = direction === 'undo'
        const name = undo ? 'Undo' : 'Redo'
        const label = changes[direction]
        const description = label ? name + ' ' + label : 'Nothing to ' + direction
        return (
          <button
            key={direction}
            data-tip={description}
            disabled={disabled || !!changes.pending || !label}
            aria-label={name}
            aria-description={description}
            aria-keyshortcuts={mod + (undo ? '+Z' : '+Shift+Z Control+Y')}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => changes.step(direction)}
          >
            {undo ? <Undo2 size={16} /> : <Redo2 size={16} />}
          </button>
        )
      })}
    </div>
  )
}
