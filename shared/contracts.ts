import type { Entry, Execution, Result, Row, Workspace } from '../src/model'
import type { Profile } from '../src/runner/profiles'
import type { Summary } from '../src/runner/metrics'
import type { HistoryRun } from '../src/runner/changes'
import type { RunSource } from '../src/runner/comparisonText'
import type { Node } from '../src/specs/openapi'

export type Space = { root: string; id: string; name: string }
export type WorkspaceInfo =
  (Space & { error?: undefined }) | { root: string; error: string; name?: string; id?: string }
export type SaveWorkspace = Pick<Workspace, 'collections' | 'environments' | 'revision'> & {
  root?: string
}
// Imported suites and standalone Newman collections may omit Postie's editor metadata.
export type Suite = Omit<Partial<Entry>, 'item' | 'request'> & {
  item?: Suite[]
  request?: Partial<NonNullable<Entry['request']>> & { url: string }
}
export type RunOptions = Omit<Partial<Execution>, 'collection'> & { collection: Suite }
export type WorkerInput = RunOptions & {
  origin?: string
  cli?: {
    globals: Row[]
    abortOnError: boolean
    scriptTimeout: number
    timeout: number
    logs: boolean
    exportGlobals: boolean
  }
}
export type RunDone = { values: Row[]; variables: Row[]; cookies: unknown; globals?: Row[] }
export type WorkerMessage = { result?: Result; done?: RunDone; error?: string }

export type RunnerResponses = {
  list: Profile[]
  search: { profile: Profile; file?: string; runs: Omit<Summary, 'requests'>[] }[]
  save: Profile
  delete: []
  clear: []
  history: HistoryRun[]
  sources: Promise<Record<string, RunSource>>
  record: { recorded: boolean; version?: string }
}
export type RunnerInput = {
  action: string
  previous?: Profile
  profile?: Omit<Profile, 'id'>
  summary?: Summary
  source?: Entry
  itemId?: string
  versions?: string[]
}
export type SpecFile = { file: string; title: string; version?: string; format?: string; error?: string }
export type SpecInput = { action: string; source?: string; file?: string }
export type SpecResponses = {
  list: SpecFile[]
  import: SpecFile
  search: (SpecFile & {
    operations?: {
      method: string
      path: string
      id: string
      title: string
      operationId: string
      tags: string
    }[]
  })[]
  read: { source: string; doc: Node }
  delete: object
}
