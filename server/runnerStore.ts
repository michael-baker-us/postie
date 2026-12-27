import type { RunnerInput, RunnerResponses } from '../shared/contracts.ts'
import type { Profile } from '../src/runner/profiles.ts'
import type { HistoryRun } from '../src/runner/changes.ts'
import type { Summary } from '../src/runner/metrics.ts'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { collectionVersion } from './collectionVersion.ts'
import { runSources } from './runSources.ts'
import { slug } from './storage.ts'
import { decode, encode } from './yaml.ts'

type RunnerHandler = <const T extends RunnerInput>(
  input: T,
) => T['action'] extends keyof RunnerResponses ? RunnerResponses[T['action']] : unknown

export function runsAt(root: string) {
  return runnerStore.bind(null, root) as RunnerHandler
}

const stat = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })

function directory(root: string, name: string, create: boolean) {
  const dir = path.join(root, name)
  const info = stat(dir)
  if (!info && create) fs.mkdirSync(dir, { mode: 0o700 })
  if (info && !info.isDirectory()) throw Error('Invalid runner directory: ' + name)
  return dir
}

function read<T>(file: string): T {
  if (!stat(file)?.isFile()) throw Error('Invalid runner file: ' + path.basename(file))
  return decode(fs.readFileSync(file, 'utf8'), file)
}

function write(file: string, value: object) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(tmp, encode(value), { flag: 'wx', mode: 0o600 })
  fs.renameSync(tmp, file)
}

const text = (value: unknown) => typeof value === 'string'
const ids = (value: unknown) => Array.isArray(value) && value.every(text)
const detail = (value: unknown) => ['all', 'none', 'failed'].includes(value as string) || ids(value)
function layoutOk(items: unknown): boolean {
  return (
    Array.isArray(items) &&
    items.every((item) => text(item) || (text(item?.folder) && layoutOk(item.items)))
  )
}

function validate(profile?: Omit<Profile, 'id'>): asserts profile is Omit<Profile, 'id'> {
  if (!profile) throw Error('Invalid run configuration.')
  const { name, collectionId, selected, layout, iterations, delay, details } = profile
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 80 ||
    !text(collectionId) ||
    !collectionId ||
    !text(profile.folderId) ||
    !text(profile.envId) ||
    !text(profile.fileName) ||
    typeof profile.stop !== 'boolean' ||
    !ids(selected) ||
    !selected.length ||
    !layoutOk(layout) ||
    !Number.isInteger(iterations) ||
    iterations < 1 ||
    iterations > 1000 ||
    !Number.isInteger(delay) ||
    delay < 0 ||
    delay > 60000 ||
    !detail(details?.request) ||
    !detail(details.response)
  )
    throw Error('Invalid run configuration.')
}

// Only numerical aggregates are retained from live results.
function metrics({ count, failures, tests, passed, average, p95, failureRate }: Summary['total']) {
  const values = { count, failures, tests, passed, average, p95, failureRate }
  if (!Object.values(values).every((value) => value === null || Number.isFinite(value)))
    throw Error('Invalid runner metrics.')
  return values
}

function aggregate({ start, duration, state, iterations, total }: Summary) {
  if (
    ![start, duration, iterations].every(Number.isFinite) ||
    !['Complete', 'Failed', 'Stopped', 'Error'].includes(state)
  )
    throw Error('Invalid run summary.')
  return {
    start,
    duration,
    state,
    iterations,
    total: metrics(total),
  }
}

function snapshot(run: Summary): HistoryRun {
  return {
    ...aggregate(run),
    requests: Object.fromEntries(
      Object.entries(run.requests).map(([id, entry]) => [id, metrics(entry)]),
    ),
  }
}

// Match the exact version loaded by the caller before changing or recording a run.
// File paths are derived from the workspace and never taken from a client path.
export function runnerStore(
  root: string,
  { action, previous, profile, summary, source, itemId, versions }: RunnerInput,
) {
  const dir = directory(root, 'runs', action === 'save')
  const entries = new Map<string, { file: string; data: Profile }>()
  for (const file of stat(dir) ? fs.readdirSync(dir) : []) {
    if (!file.endsWith('.run.yaml')) continue
    const data = read<Profile>(path.join(dir, file))
    validate(data)
    if (!/^[a-f0-9-]{36}$/.test(data.id) || entries.has(data.id))
      throw Error('Invalid or duplicate run ID.')
    entries.set(data.id, { file, data })
  }
  if (action === 'list') return [...entries.values()].map((entry) => entry.data)
  // Read all summaries in one pass. Keep version trees and request-level metrics out of search.
  if (action === 'search') {
    const local = directory(root, '.local', false)
    return [...entries.values()].map(({ data: profile, file: config }) => {
      const file = path.join(local, profile.id + '.history.yaml')
      const runs = stat(file) ? read<HistoryRun[]>(file).map(aggregate) : []
      return { profile, file: 'runs/' + config, runs }
    })
  }
  const current = previous && entries.get(previous.id)
  if (previous && (!current || !isDeepStrictEqual(previous, current.data)))
    throw Error('Run configuration changed on disk. Reopen the runner to refresh it.')

  if (action === 'save') {
    validate(profile)
    const name = profile.name.trim()
    const file = slug(name) + '.run.yaml'
    const target = path.join(dir, file)
    if (current?.file !== file && stat(target)) throw Error('Choose a different configuration name.')
    const {
      collectionId,
      folderId,
      envId,
      iterations,
      delay,
      stop,
      fileName,
      selected,
      layout,
      details,
    } = profile
    const saved = {
      id: current?.data.id ?? randomUUID(),
      name,
      collectionId,
      folderId,
      envId,
      iterations,
      delay,
      stop,
      fileName,
      selected,
      layout,
      details,
    }
    write(target, saved)
    if (current && current.file !== file) fs.unlinkSync(path.join(dir, current.file))
    return saved
  }

  if (!current) throw Error('Run configuration changed on disk. Reopen the runner to refresh it.')
  const local = directory(root, '.local', action === 'record')
  const file = path.join(local, current.data.id + '.history.yaml')
  if (action === 'delete' || action === 'clear') {
    if (stat(file)) fs.unlinkSync(file)
    if (action === 'delete') fs.unlinkSync(path.join(dir, current.file))
    return []
  }
  const history = stat(file)
    ? read<HistoryRun[]>(file).map((run) => ({
        ...snapshot(run),
        ...(run.version && { version: run.version, tree: run.tree }),
      }))
    : []
  if (action === 'history') return history
  if (action === 'sources') return runSources(root, history, itemId, versions)
  if (action !== 'record') throw Error('Unknown runner action.')
  const ignore = path.join(local, '.gitignore')
  if (!stat(ignore)) fs.writeFileSync(ignore, '*.history.yaml\n', { flag: 'wx' })
  if (!summary) throw Error('Invalid run summary.')
  const run = snapshot(summary)
  if (source) {
    if (source.id !== current.data.collectionId) throw Error('Collection does not match configuration.')
    Object.assign(run, collectionVersion(source))
    // Keep one tree per version on its newest run. Trimming the oldest records
    // can never orphan a reference, even if the collection is later reverted.
    for (const old of history) if (old.version === run.version) delete old.tree
  }
  const next = [run, ...history].slice(0, 100)
  write(file, next)
  return { recorded: true, version: run.version }
}
