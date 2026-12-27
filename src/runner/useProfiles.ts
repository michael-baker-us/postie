import { useEffect, useState } from 'react'
import { api } from '../api'
import { useLocal } from '../preferences'
import type { Workspace } from '../model'
import type { Profile, Plan } from './profiles'
import type { Summary } from './metrics'

export function useProfiles({ workspaceId, root }: Workspace) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [current, setCurrent] = useState<Profile>()
  const [session, setSession] = useState(0)
  const [error, setError] = useState('')
  const [recorded, setRecorded] = useLocal<string[]>('runner.record.' + root, [])
  const record = !!current && recorded.includes(current.id)

  useEffect(() => {
    api('runner', { workspaceId, action: 'list' }).then(setProfiles, (error) => setError(String(error)))
  }, [workspaceId])

  const request = (action: string, extra?: object) =>
    api('runner', { workspaceId, action, previous: current, ...extra })

  function choose(next?: Profile) {
    setCurrent(next)
    setSession((value) => value + 1)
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
    setCurrent(saved)
  }
  async function remove() {
    await request('delete')
    if (record) toggle()
    setProfiles((old) => old.filter((p) => p.id !== current!.id))
    choose()
  }

  return {
    profiles,
    current,
    session,
    error,
    record,
    choose,
    toggle,
    save,
    remove,
    recordRun: (summary: Summary) => request('record', { summary }),
    history: (clear: boolean): Promise<Summary[]> => request(clear ? 'clear' : 'history'),
  }
}
