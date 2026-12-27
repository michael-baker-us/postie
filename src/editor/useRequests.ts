import { useEffect, useRef, useState } from 'react'
import { run } from '../api'
import type { Session } from '../app/session'
import { flatten, selected, type Config, type RecordLine, type Result } from '../model'
import type { Execute } from '../runner/useCollectionRun'
import type { Change } from '../workspace/changeHistory'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'

export function useRequests(
  workspace: WorkspaceState,
  session: Session | undefined,
  config: Config,
  { dialog, close, runner }: WorkspaceActions,
) {
  const {
    ws,
    currentWs,
    env,
    environment,
    variables,
    entry,
    parents,
    drafts,
    changes,
    persist,
    message,
    setHistory,
  } = workspace
  const { active, keepOpen, historyEntries } = workspace.tabs
  const [results, setResults] = useState<Session['results']>(session?.results ?? {})
  // Retain the matching response while its History tab is open. A subsequent
  // send in Collections can then replace its own result independently.
  const previousHistory = useRef(historyEntries)
  useEffect(() => {
    const previous = previousHistory.current
    previousHistory.current = historyEntries
    if (previous === historyEntries) return
    setResults((old) => {
      const next = { ...old }
      for (const id of Object.keys(previous)) if (!historyEntries[id]) delete next[id]
      for (const [id, snapshot] of Object.entries(historyEntries)) {
        const result = old[snapshot.id]
        if (!previous[id] && result?.snapshot === snapshot) next[id] = { ...result, id }
      }
      return next
    })
  }, [historyEntries])
  const [sending, setSending] = useState<'request' | 'download'>()
  const busy = !!sending
  const control = useRef<AbortController | null>(null)
  const cookies = useRef<unknown>(session?.cookies)
  const execute: Execute = async (input, report, controller) => {
    const { collection, environment } = input
    const vars = variables.current.get(collection.id)
    const snapshots = new Map(flatten([collection]).map(({ node }) => [node.id, node]))
    // Publish a group of fast responses together so the whole workspace and
    // history don't have to render for every item. Always drain on stop/error.
    const pending: Result[] = []
    let timer: number | undefined
    function flush() {
      clearTimeout(timer)
      timer = undefined
      if (!pending.length) return
      const batch = pending.splice(0)
      const history: RecordLine[] = []
      const updates: Session['results'] = Object.create(null)
      for (const r of batch) {
        const { method, url, id, name, code, ms, logs, error } = r
        const source = snapshots.get(id)
        const snapshot = source && { ...source }
        if (snapshot) history.push({ method, url, id, name, code, ms, logs, error, snapshot })
        // Missing details in a summary must not replace a complete editor response.
        if (!r.responseHidden && !r.bodyOmitted) {
          const { requestDetails, ...response } = r
          updates[id] = { ...response, snapshot }
        }
      }
      report(batch)
      history.reverse()
      if (history.length) setHistory((old) => history.concat(old).slice(0, 100))
      if (Object.keys(updates).length) setResults((old) => ({ ...old, ...updates }))
    }
    const done = await run(
      {
        ...input,
        cookies: cookies.current,
        collection: vars ? { ...collection, variable: vars } : collection,
      },
      controller.signal,
      (r) => {
        pending.push(r)
        timer ??= window.setTimeout(flush, 100)
      },
    ).finally(flush)
    cookies.current = done.cookies
    // The SDK normalizes the UI's secret type to 'any' after a run.
    const secretKeys = new Set(
      collection.variable?.filter((v) => v.type === 'secret' || v.secret).map((v) => v.key),
    )
    const previous = vars ?? collection.variable ?? []
    const variableChange =
      previous.length !== done.variables.length ||
      previous.some(
        (row, i) =>
          row.key !== done.variables[i].key ||
          row.value !== done.variables[i].value ||
          !!row.disabled !== !!done.variables[i].disabled,
      )
    const update: Change = {
      label: 'update variables from run',
      scope: variableChange ? collection.id : undefined,
    }
    let saved = false
    if (environment) {
      const next = structuredClone(currentWs.current)
      const dest = next.environments.find((n) => n.id === environment.id)
      const normalized = done.values.map((r) => {
        const old = environment.values?.find((v) => v.key === r.key)
        if (old && old.value === r.value && !!old.disabled === !!r.disabled) return old
        return { ...old, ...r, ...(old?.type === 'secret' && { type: 'secret' }) }
      })
      if (dest && JSON.stringify(environment.values) !== JSON.stringify(normalized)) {
        if (JSON.stringify(dest.values) !== JSON.stringify(environment.values))
          throw Error('Environment changed during run. Script updates could not be saved.')
        dest.values = normalized
        await persist(next, update)
        saved = true
      }
    }
    if (variableChange) {
      if (!saved) changes.record(update)
      variables.current.set(
        collection.id,
        done.variables.map((v) => (secretKeys.has(v.key) ? { ...v, type: 'secret' } : v)),
      )
    }
  }
  async function send(download = false) {
    if (runner.running) return message('Wait for the collection run to finish before sending a request.')
    if (busy) {
      control.current?.abort()
      return
    }
    if (!entry?.request?.url.trim()) {
      message('Enter a URL to send a request')
      return
    }
    if (dialog === 'capture') close()
    keepOpen(active)
    // Replay the snapshot in its original folder scope without using the live request draft.
    const source =
      workspace.historySource && parents.length
        ? parents.reduceRight((child, parent) => ({ ...parent, item: [child] }), entry)
        : parents[0] || { id: 'temp', name: 'Unsaved', item: [entry] }
    const controller = new AbortController()
    control.current = controller
    setSending(download ? 'download' : 'request')
    try {
      await execute(
        { collection: selected(source, new Set([active]), drafts), environment, ...config, download },
        () => {},
        controller,
      )
    } catch (e) {
      message(controller.signal.aborted ? 'Request cancelled' : String(e))
    } finally {
      setSending(undefined)
      control.current = null
    }
  }
  useEffect(() => {
    if (session) return
    if (active !== 'list-products' || env !== 'development' || !ws.example) return
    const controller = new AbortController()
    run(null, controller.signal, (r) =>
      setResults((old) => (old[r.id] ? old : { ...old, [r.id]: r })),
    ).catch((e) => {
      if (!controller.signal.aborted) message(String(e))
    })
    return () => controller.abort()
  }, [])

  return { results, cookies, execute, send, busy, sending }
}
export type Requests = ReturnType<typeof useRequests>
