import type { Entry } from '../src/model.ts'
import type { HistoryRun, Item } from '../src/runner/changes.ts'
import type { RunSource } from '../src/runner/comparisonText.ts'
import { execFile } from 'node:child_process'
import { isDeepStrictEqual, promisify } from 'node:util'
import { collectionVersion } from './collectionVersion.ts'
import { decode } from './yaml.ts'

const execute = promisify(execFile)
async function git(cwd: string, args: string[], input?: string) {
  const task = execute('git', ['--no-pager', '-c', 'core.fsmonitor=false', ...args], {
    cwd,
    env: {
      ...process.env,
      GIT_NO_LAZY_FETCH: '1',
      GIT_TERMINAL_PROMPT: '0',
      GIT_NO_REPLACE_OBJECTS: '1',
    },
    timeout: 4000,
    maxBuffer: 12 * 1024 * 1024,
    encoding: 'buffer',
  })
  task.child.stdin!.on('error', () => {})
  task.child.stdin!.end(input)
  return (await task).stdout
}

// Restrict the candidate set to Postie documents in this workspace. Git receives
// only fixed pathspecs and object IDs from its own log, never a user-supplied ref.
async function candidates(root: string, kind: string) {
  const suffix = kind === 'Request' ? '.request.yaml' : '/_' + kind.toLowerCase() + '.yaml'
  const log = await git(root, [
    'log',
    '--no-color',
    '--no-show-signature',
    '--no-ext-diff',
    '--no-textconv',
    '--no-renames',
    '--raw',
    '--no-abbrev',
    '--relative',
    '--format=%H',
    '-z',
    '-n',
    '300',
    'HEAD',
    '--',
    'collections/',
  ])
  const entries = log.toString().split('\0')
  const files = new Map<string, { file: string; commit: string }>()
  let commit
  for (let i = 0; i < entries.length && files.size < 1500; i++) {
    const row = entries[i].trim()
    if (/^[a-f0-9]{40,64}$/.test(row)) commit = row
    if (!row.startsWith(':')) continue
    const file = entries[++i]
    const [, mode, , oid] = row.split(' ')
    if (
      commit &&
      /^100(644|755)$/.test(mode) &&
      /^[a-f0-9]{40,64}$/.test(oid) &&
      file.startsWith('collections/') &&
      file.endsWith(suffix) &&
      !files.has(oid)
    )
      files.set(oid, { file, commit: commit.slice(0, 8) })
  }
  return files
}

async function* documents(root: string, files: Awaited<ReturnType<typeof candidates>>, id: string) {
  const batch = [...files.keys()]
  for (let i = 0; i < batch.length; i += 80) {
    const ids = batch.slice(i, i + 80)
    const data = await git(root, ['cat-file', '--batch'], ids.join('\n') + '\n')
    let offset = 0
    for (const oid of ids) {
      const end = data.indexOf(10, offset)
      const [hash, type, size] = data.toString('utf8', offset, end).split(' ')
      if (hash !== oid || type !== 'blob') break
      const text = data.toString('utf8', end + 1, end + 1 + Number(size))
      offset = end + 2 + Number(size)
      if (!text.includes(id)) continue
      const { file, commit } = files.get(oid)!
      try {
        const { order, ...entry } = decode<Entry & { order?: string[] }>(text, file)
        if (entry.id === id && !Object.hasOwn(entry, 'item')) yield { entry, commit }
      } catch {
        // A malformed file in an older revision doesn't invalidate other commits.
      }
    }
  }
}

// Names and paths can change. Match by stable ID and every recorded field,
// independent of commit timestamps or the contents of the working tree.
export async function runSources(root: string, history: HistoryRun[], id: unknown, versions: unknown) {
  const result: Record<string, RunSource> = {}
  if (!Array.isArray(versions) || versions.length > 2 || typeof id !== 'string') return result
  const wanted = new Map<string, Item>()
  for (const run of history) {
    if (!run.tree || !versions.includes(run.version)) continue
    const item = run.tree.find((node) => node.id === id)
    if (item) wanted.set(run.version!, item)
  }
  try {
    for (const kind of new Set([...wanted.values()].map((item) => item.kind))) {
      const files = await candidates(root, kind)
      for await (const source of documents(root, files, id)) {
        const item = collectionVersion(source.entry).tree[0]
        for (const [version, target] of wanted) {
          if (
            target.kind === kind &&
            item.name === target.name &&
            item.method === target.method &&
            isDeepStrictEqual(item.fields, target.fields)
          ) {
            result[version] = source
            wanted.delete(version)
          }
        }
        if (!wanted.size) return result
      }
    }
  } catch {
    // No Git, incomplete history or limits exceeded. Recorded field changes still work.
  }
  return result
}
