import { useLayoutEffect, useRef, useState } from 'react'
import type { Capture } from '../model'
import { pick, type WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import type { PickSource } from './Capture'

export function useCapture(workspace: WorkspaceState, { dialog, close, dialogSet }: WorkspaceActions) {
  const {
    ws,
    environment,
    entry,
    info,
    drafts,
    collectionRows,
    scopeId,
    variables,
    changes,
    persist,
    updateDraft,
    message,
  } = workspace
  const { active, keepOpen } = workspace.tabs
  const [captureSource, setCaptureSource] = useState<PickSource & { id: number }>({ id: 0 })
  const [captureLine, setCaptureLine] = useState<number>()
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
    const draft = !!drafts[active] || !info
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
    const pendingRule = refresh && draft && updateDraft({ ...entry, captures }, workspace.savedEntry)
    message(
      (value === undefined ? 'Saved rule for {{' : 'Saved {{') +
        key +
        '}}' +
        (pendingRule ? '. Save the request to keep the rule.' : ''),
    )
  }

  return { capture, captureSource, captureLine, setCaptureLine, saveCapture }
}
