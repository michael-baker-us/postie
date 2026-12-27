import { development, samples } from '../server/demo.js'
import type { Workspace } from '../src/model'
import type { Profile } from '../src/runner/profiles'
import type { HistoryRun } from '../src/runner/changes'

export const origin = 'https://postie.invalid'
const workspace: Workspace = {
  workspaceId: 'default',
  workspaceName: 'Demo workspace',
  root: 'In this tab',
  revision: '0',
  example: true,
  origin,
  collections: samples,
  environments: [development],
  dynamicVariables: {
    $uuid: 'Random UUID',
    $guid: 'Random UUID',
    $timestamp: 'Unix timestamp in seconds',
    $isoTimestamp: 'Date and time in ISO format',
    $randomInt: 'Random integer from 0 to 1000',
  },
}

type RunnerAction = {
  action: string
  previous?: Profile
  profile: Profile
  summary: HistoryRun
}
const profiles = new Map<string, Profile>()
const history = new Map<string, HistoryRun[]>()

function runner({ action, previous, profile, summary }: RunnerAction) {
  const id = previous?.id ?? crypto.randomUUID()
  switch (action) {
    case 'search':
      return [...profiles.values()].map((profile) => ({ profile, runs: history.get(profile.id) ?? [] }))
    case 'list':
      return [...profiles.values()]
    case 'save': {
      const saved = { ...profile, id }
      profiles.set(id, saved)
      return saved
    }
    case 'delete':
      profiles.delete(id)
      history.delete(id)
      return
    case 'record':
      history.set(id, [summary, ...(history.get(id) ?? [])].slice(0, 100))
      return
    case 'clear':
      history.delete(id)
      return []
    case 'history':
      return history.get(id) ?? []
  }
}

// No disk access or fallback to the local server. The demo resets on reload.
export function demoApi(action: string, input: unknown) {
  switch (action) {
    case 'load':
      return structuredClone(workspace)
    case 'save':
      Object.assign(workspace, structuredClone(input), { revision: crypto.randomUUID() })
      return { revision: workspace.revision }
    case 'runner':
      return runner(input as RunnerAction)
    default:
      throw Error('This feature is available in the local app.')
  }
}
