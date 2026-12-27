import { useEffect, useState } from 'react'
import { api } from '../api'
import { useLocal } from '../preferences'
import type { Entry, Workspace } from '../model'
import type { Profile, Plan } from './profiles'
import type { HistoryRun } from './changes'
import type { Summary } from './metrics'

export function useProfiles({ workspaceId, root }: Workspace, initial?: Profile) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [current, setCurrent] = useState<Profile | undefined>(initial)
  const [session, setSession] = useState(0)
  const [error, setError] = useState('')
  const [recorded, setRecorded] = useLocal<string[]>('runner.record.' + root, [])
  const [reports, setReports] = useLocal<string[]>('runner.reports.' + root, [])
  const [report, setReport] = useState(!!initial && reports.includes(initial.id))
  const record = !!current && recorded.includes(current.id)

  useEffect(() => {
    api('runner', { workspaceId, action: 'list' }).then(setProfiles, (error) => setError(String(error)))
  }, [workspaceId])

  const request = (action: string, extra?: object) =>
    api('runner', { workspaceId, action, previous: current, ...extra })

  function choose(next?: Profile) {
    setCurrent(next)
    setReport(!!next && reports.includes(next.id))
    setSession((value) => value + 1)
  }
  function toggleReport() {
    if (current) {
      setReports(report ? reports.filter((id) => id !== current.id) : [...reports, current.id])
    }
    setReport(!report)
  }
  function toggle() {
    const id = current!.id
    setRecorded(record ? recorded.filter((key) => key !== id) : [...recorded, id])
  }
  async function save(plan: Plan, name: string, copy: boolean) {
    const saved: Profile = await request('save', {
      previous: copy ? undefined : current,
      profile: { ...plan, name },
    })
    setProfiles((old) => [saved, ...old.filter((p) => p.id !== saved.id)])
    if (report && !reports.includes(saved.id)) setReports([...reports, saved.id])
    setCurrent(saved)
  }
  async function remove() {
    await request('delete')
    if (record) toggle()
    if (report) toggleReport()
    setProfiles((old) => old.filter((p) => p.id !== current!.id))
    choose()
  }

  return {
    profiles,
    current,
    session,
    error,
    record,
    report,
    toggleReport,
    choose,
    toggle,
    save,
    remove,
    recordRun: (summary: Summary, source: Entry) => request('record', { summary, source }),
    history: (clear: boolean): Promise<HistoryRun[]> => request(clear ? 'clear' : 'history'),
  }
}
