import type {
  WorkspaceInfo,
  RunnerInput,
  RunnerResponses,
  SpecInput,
  SpecResponses,
  SaveWorkspace,
} from '../shared/contracts.ts'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { encode, decode } from './yaml.ts'
import { upgradeWorkspace } from './migrate.ts'
import { specStore } from './specStore.ts'
import { runnerStore } from './runnerStore.ts'
import { slug, storage } from './storage.ts'

type RunnerHandler = <const T extends RunnerInput>(
  input: T,
) => T['action'] extends keyof RunnerResponses ? RunnerResponses[T['action']] : unknown
type SpecHandler = <const T extends SpecInput>(
  input: T,
) => T['action'] extends keyof SpecResponses ? SpecResponses[T['action']] : unknown

const metadata = '_workspace.yaml'
const stat = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })

function writeInfo(root: string, id: string, name: string) {
  const target = path.join(root, metadata)
  const tmp = target + '.' + randomUUID() + '.tmp'
  fs.writeFileSync(tmp, encode({ id, name }), { flag: 'wx', mode: 0o600 })
  fs.renameSync(tmp, target)
}

function readInfo(file: string) {
  try {
    const { id, name } = decode<{ id: string; name: string }>(fs.readFileSync(file, 'utf8'), file)
    if (typeof id === 'string' && id && typeof name === 'string' && name.trim()) return { id, name }
  } catch {
    // A broken checkout should only affect its own workspace.
  }
}

// The original directory stays the default. Additional workspaces are discovered
// from their own metadata so checking out a project needs no machine-specific registry.
export function workspaces(home: string) {
  const base = path.join(home, 'workspaces')
  const primary = storage(home)
  // Keep just the most recently scanned secondary workspace in memory.
  const cache = {}

  function list() {
    const file = path.join(home, metadata)
    const name = stat(file)?.isFile() && readInfo(file)?.name
    const entries: WorkspaceInfo[] = [{ id: 'default', name: name || 'Local Workspace', root: home }]
    const dir = stat(base)
    if (!dir) return entries
    if (!dir.isDirectory()) throw Error('Invalid workspaces directory')
    const seen = new Map<string, { root: string; error?: string }>()
    for (const child of fs.readdirSync(base, { withFileTypes: true })) {
      if (!child.isDirectory()) continue
      const root = path.join(base, child.name)
      if (stat(path.join(root, '_workspace.json'))?.isFile()) {
        try {
          upgradeWorkspace(root)
        } catch (error) {
          entries.push({ root, error: (error as Error).message })
          continue
        }
      }
      const info = path.join(root, metadata)
      if (!stat(info)?.isFile()) continue
      const data = readInfo(info)
      if (!data || data.id === 'default') {
        entries.push({ root, error: 'Invalid workspace metadata in ' + info })
        continue
      }
      const previous = seen.get(data.id)
      if (previous) {
        // Never choose between two copies of the same workspace for a write.
        previous.error = 'Duplicate workspace ID in ' + path.join(previous.root, metadata)
        entries.push({ root, error: 'Duplicate workspace ID in ' + info })
        continue
      }
      const entry = { ...data, root }
      seen.set(data.id, entry)
      entries.push(entry)
    }
    return entries
  }

  function find(id: unknown, restore = false) {
    const entries = list()
    const match = entries.find((entry) => entry.error === undefined && entry.id === id)
    if (match) return match
    if (restore) return entries[0]
    throw Error('Workspace not found. Reopen the workspace menu to refresh the list.')
  }

  function uniqueName(value: unknown, except?: string) {
    const name = typeof value === 'string' ? value.trim().normalize('NFC') : ''
    if (!name || name.length > 80) throw Error('Enter a workspace name of up to 80 characters.')
    if (
      list().some(
        (entry) =>
          entry.error === undefined &&
          entry.id !== except &&
          entry.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error('A workspace with this name already exists.')
    return name
  }

  function create(value: unknown) {
    const name = uniqueName(value)
    fs.mkdirSync(base, { recursive: true })
    const prefix = path.join(base, slug(name))
    let root = prefix
    for (let i = 2; stat(root); i++) root = prefix + '-' + i
    fs.mkdirSync(root, { mode: 0o700 })
    const id = randomUUID()
    storage(root, { seedSamples: false })
    writeInfo(root, id, name)
    return id
  }

  function rename(id: string, value: unknown) {
    const entry = find(id)
    const name = uniqueName(value, id)
    writeInfo(entry.root, id, name)
    return { ...entry, name }
  }

  function open(id: unknown = 'default', restore = false, readOnly = false) {
    // Only use paths discovered on disk. The client supplies an ID, never a path.
    const entry = find(id, restore)
    const db =
      entry.id === 'default' ? primary : storage(entry.root, { seedSamples: false, readOnly, cache })
    return {
      specs: specStore.bind(null, entry.root) as SpecHandler,
      runner: runnerStore.bind(null, entry.root) as RunnerHandler,
      load: () => ({ ...db.load(), workspaceId: entry.id, workspaceName: entry.name }),
      save: (data: SaveWorkspace) => {
        if (data.root && data.root !== entry.root)
          throw Error('Workspace location changed. Reload before saving.')
        return (db as typeof primary).saveWithFiles(data)
      },
    }
  }
  return { list, open, create, rename }
}
