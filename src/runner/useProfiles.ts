import type { RunnerResponses, RunnerInput } from '../../shared/contracts'
import { useEffect, useRef, useState } from 'react'
import { api, isDemo } from '../api'
import { useLocal } from '../preferences'
import { flatten, type Entry, type Workspace } from '../model'
import type { Profile, Plan } from './profiles'
import type { RunSource, SourceReader } from './comparisonText'
import type { HistoryRun } from './changes'
import type { Summary } from './metrics'

export function useProfiles({ workspaceId, root }: Workspace, opened: boolean) {
  // A bounded cache preserves drafts across runner tabs, never in browser storage.
  const snapshots = useRef(new Map<string, Entry>())
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(false)
  const [savingId, setSavingId] = useState<string>()
  const [error, setError] = useState('')
  const [recorded, setRecorded] = useLocal<string[]>('runner.record.' + root, [])
  const [reports, setReports] = useLocal<string[]>('runner.reports.' + root, [])

  useEffect(() => {
    if (!opened) return
    let cancelled = false
    setLoading(true)
    setError('')
    api('runner', { workspaceId, action: 'list' })
      .then((list) => {
        if (!cancelled) setProfiles(list)
      })
      .catch((error) => {
        if (!cancelled) setError(String(error))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [workspaceId, opened])

  function forTab(
    id: string,
    current: Profile | undefined,
    draftReport: boolean,
    setDraftReport: (value: boolean) => void,
  ) {
    const report = current ? reports.includes(current.id) : draftReport
    const record = !!current && recorded.includes(current.id)
    const request = <A extends keyof RunnerResponses>(action: A, extra?: Omit<RunnerInput, 'action'>) =>
      api('runner', { workspaceId, action, previous: current, ...extra })

    function toggleReport() {
      if (current) {
        setReports(report ? reports.filter((id) => id !== current.id) : [...reports, current.id])
      } else setDraftReport(!report)
    }
    function toggle() {
      const id = current!.id
      setRecorded(record ? recorded.filter((key) => key !== id) : [...recorded, id])
    }
    async function write<T>(operation: () => Promise<T>) {
      setSavingId(id)
      try {
        return await operation()
      } finally {
        setSavingId(undefined)
      }
    }
    async function save(plan: Plan, name: string, copy: boolean) {
      const saved = await request('save', {
        previous: copy ? undefined : current,
        profile: { ...plan, name },
      })
      setProfiles((old) => [saved, ...old.filter((p) => p.id !== saved.id)])
      if (report && !reports.includes(saved.id)) setReports([...reports, saved.id])
      return saved
    }
    function forget() {
      for (const key of snapshots.current.keys())
        if (key.startsWith(current!.id + '/')) snapshots.current.delete(key)
    }
    async function recordRun(summary: Summary, source: Entry) {
      const result = await request('record', { summary, source })
      if (!result?.version) return
      const saved = snapshots.current
      const key = current!.id + '/' + result.version
      saved.delete(key)
      saved.set(key, source)
      if (saved.size > 100) saved.delete(saved.keys().next().value!)
    }
    const readSources: SourceReader = async (itemId, versions) => {
      const result: Record<string, RunSource> = {}
      const missing = []
      for (const version of versions) {
        const source = snapshots.current.get(current!.id + '/' + version)
        const entry = source && flatten([source]).find(({ node }) => node.id === itemId)?.node
        if (entry) result[version] = { entry }
        else missing.push(version)
      }
      if (missing.length && !isDemo)
        Object.assign(result, await request('sources', { itemId, versions: missing }))
      return result
    }
    async function history(clear: boolean): Promise<HistoryRun[]> {
      const runs = await request(clear ? 'clear' : 'history')
      if (clear) forget()
      return runs
    }
    async function remove() {
      await request('delete')
      forget()
      if (record) toggle()
      if (report) toggleReport()
      setProfiles((old) => old.filter((p) => p.id !== current!.id))
    }

    return {
      profiles,
      current,
      loading,
      saving: !!savingId,
      error,
      record,
      report,
      toggleReport,
      toggle,
      save: (plan: Plan, name: string, copy: boolean) => write(() => save(plan, name, copy)),
      remove: () => write(remove),
      recordRun,
      readSources,
      history,
    }
  }
  return { profiles, loading, error, savingId, forTab }
}
