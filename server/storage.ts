import type { Entry } from '../src/model.ts'
import type { SaveWorkspace } from '../shared/contracts.ts'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { encode, decode } from './yaml.ts'
import { upgradeWorkspace } from './migrate.ts'
import { samples, development } from './demo.ts'

type DiskEntry = Entry & { order?: string[] }
type Kind = 'collection' | 'item' | 'environment'
type Parsed = Map<string, { text: string; data: DiskEntry }>
type StorageOptions = {
  readOnly?: boolean
  seedSamples?: boolean
  cache?: { root?: string; parsed?: Parsed }
}
type Revision = { revision: string; sourceFiles: Record<string, string> }
type Store = { load: () => SaveWorkspace & Revision & { root: string } }
type WritableStore = Store & {
  save: (data: SaveWorkspace) => string
  saveWithFiles: (data: SaveWorkspace) => Revision
}

const collectionOrder = path.join('collections', '_order.yaml')

export function slug(name: string) {
  return (
    name
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .slice(0, 60)
      .replace(/^-|-$/g, '') || 'untitled'
  )
}

function sortByOrder(nodes: Entry[], order: unknown) {
  if (!Array.isArray(order)) throw Error('Expected an array of IDs for collection or folder order')
  const positions = new Map(order.map((id, index) => [id, index]))
  return nodes.sort(
    (a, b) => (positions.get(a.id) ?? order.length) - (positions.get(b.id) ?? order.length),
  )
}

function serialize({ collections, environments }: SaveWorkspace) {
  const files = new Map<string, DiskEntry | string[]>()
  const ids = new Set<string>()
  function visit(entries: DiskEntry[], dir: string, type: Kind) {
    const names = new Map<string, number>()
    for (const { item, ...node } of entries) {
      if (!node.name?.trim() || !node.id || ids.has(node.id)) throw Error('Missing name or duplicate ID')
      ids.add(node.id)
      const base = slug(node.name)
      let name = base,
        suffix = names.get(base) ?? 2
      while (names.has(name)) name = base + '-' + suffix++
      names.set(base, suffix)
      if (name !== base) names.set(name, 2)
      let file
      if (item) {
        const folder = path.join(dir, name)
        file = path.join(folder, type === 'collection' ? '_collection.yaml' : '_folder.yaml')
        node.order = item.map((child) => child.id)
        visit(item, folder, 'item')
      } else {
        if (type !== 'environment' && !node.request) throw Error('Missing request')
        file = path.join(dir, name + (type === 'environment' ? '.environment.yaml' : '.request.yaml'))
      }
      files.set(file, node)
    }
  }
  visit(collections, 'collections', 'collection')
  visit(environments, 'environments', 'environment')
  return files
}

export function storage(root: string, options?: StorageOptions & { readOnly?: false }): WritableStore
export function storage(root: string, options: StorageOptions): Store
export function storage(
  root: string,
  { readOnly = false, seedSamples = true, cache = {} }: StorageOptions = {},
): Store | WritableStore {
  upgradeWorkspace(root, readOnly)
  const resolve = (file: string) => path.join(root, file)
  function scan(forLoad = false) {
    const files = new Map<string, DiskEntry | string[]>()
    const contents: [string, string][] = []
    // Always read and hash the actual files, including changes from Git that
    // preserve size and mtime. Reuse YAML parsing for unchanged requests only.
    const parsed: Parsed = new Map()
    let remaining = 16 * 1024 * 1024
    const sourceFiles: Record<string, string> = Object.create(null)
    function read(file: string) {
      const text = fs.readFileSync(resolve(file), 'utf8')
      contents.push([file, text])
      const previous = cache.root === root ? cache.parsed?.get(file) : undefined
      const data = previous?.text === text ? previous.data : decode<DiskEntry>(text, file)
      const reuse = file.endsWith('.request.yaml') && text.length <= remaining && parsed.size < 20000
      if (reuse) {
        parsed.set(file, { text, data })
        remaining -= text.length
      }
      if (data?.id) sourceFiles[data.id] = file.split(path.sep).join('/')
      files.set(file, data)
      // Callers edit loaded nodes in place. Never expose cached objects.
      return forLoad && reuse ? structuredClone(data) : data
    }
    function load(dir: string, type: Kind): Entry[] {
      const stat = fs.lstatSync(resolve(dir), { throwIfNoEntry: false })
      if (!stat && type === 'environment' && readOnly) return []
      if (!stat?.isDirectory()) throw Error('Invalid workspace directory ' + resolve(dir))
      const result = []
      for (const entry of fs.readdirSync(resolve(dir), { withFileTypes: true })) {
        const file = path.join(dir, entry.name)
        if (entry.isSymbolicLink()) throw Error('Symlinks are not supported in ' + dir)
        if (entry.isDirectory() && type !== 'environment') {
          const meta = path.join(file, type === 'collection' ? '_collection.yaml' : '_folder.yaml')
          if (!fs.existsSync(resolve(meta))) continue
          if (fs.lstatSync(resolve(meta)).isSymbolicLink()) throw Error('Invalid metadata file')
          const { order = [], ...data } = read(meta)
          const item = sortByOrder(load(file, 'item'), order)
          result.push({ ...data, item })
        } else if (
          entry.isFile() &&
          ((type === 'item' && file.endsWith('.request.yaml')) ||
            (type === 'environment' && file.endsWith('.environment.yaml')))
        )
          result.push(read(file))
      }
      return result
    }
    const collections = load('collections', 'collection')
    // Existing workspaces used the sample collection first, then directory order.
    const order = fs.lstatSync(resolve(collectionOrder), { throwIfNoEntry: false })?.isFile()
      ? read(collectionOrder)
      : ['store']
    sortByOrder(collections, order)
    const environments = load('environments', 'environment')
    const revision = createHash('sha256').update(JSON.stringify(contents.sort())).digest('hex')
    cache.root = root
    cache.parsed = parsed
    return { files, data: { collections, environments, revision, root, sourceFiles } }
  }
  function save(next: SaveWorkspace) {
    const { data, files } = scan()
    if (next.revision !== data.revision)
      throw Error('Workspace changed on disk. Reload before saving to avoid overwriting changes.')
    const updated = serialize(next)
    // Avoid adding metadata to legacy workspaces on unrelated request edits.
    const order = next.collections.map((node) => node.id)
    if (files.has(collectionOrder) || order.some((id, i) => id !== data.collections[i]?.id))
      updated.set(collectionOrder, order)
    // Check all destinations before changing anything, including unmanaged directories.
    const checked = new Set()
    for (const file of updated.keys()) {
      for (let p = path.dirname(file); p !== '.' && !checked.has(p); p = path.dirname(p)) {
        const stat = fs.lstatSync(resolve(p), { throwIfNoEntry: false })
        if (stat && !stat.isDirectory()) throw Error('Invalid directory ' + p)
        checked.add(p)
      }
      if (!files.has(file) && fs.lstatSync(resolve(file), { throwIfNoEntry: false }))
        throw Error('File already exists: ' + file)
    }
    for (const [file, node] of updated) {
      if (isDeepStrictEqual(files.get(file), node)) continue
      const target = resolve(file)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      const tmp = target + '.' + randomUUID() + '.tmp'
      fs.writeFileSync(tmp, encode(node), { flag: 'wx', mode: 0o600 })
      fs.renameSync(tmp, target)
    }
    for (const file of files.keys())
      if (!updated.has(file)) {
        fs.unlinkSync(resolve(file))
        for (let dir = path.dirname(file); path.dirname(dir) !== '.'; dir = path.dirname(dir)) {
          if (fs.readdirSync(resolve(dir)).length) break
          fs.rmdirSync(resolve(dir))
        }
      }
    const { revision, sourceFiles } = scan().data
    return { revision, sourceFiles }
  }
  if (readOnly) return { load: () => scan(true).data }
  const seed = !fs.existsSync(resolve('collections'))
  const createEnv = !fs.existsSync(resolve('environments'))
  for (const dir of ['collections', 'environments']) {
    fs.mkdirSync(resolve(dir), { recursive: true })
    if (!fs.lstatSync(resolve(dir)).isDirectory()) throw Error('Invalid workspace directory')
  }
  if (!fs.existsSync(resolve('.gitignore')))
    fs.writeFileSync(resolve('.gitignore'), 'environments/\n*.tmp\n', { flag: 'wx' })
  // The checkout already contains its sample collections. Seed the separate spec
  // library once, leaving existing libraries and deleted samples alone.
  const checkout = fileURLToPath(new URL('../workspace', import.meta.url))
  if (
    seedSamples &&
    (seed || root === checkout) &&
    !fs.lstatSync(resolve('specs'), { throwIfNoEntry: false })
  ) {
    fs.mkdirSync(resolve('specs'), { mode: 0o700 })
    fs.copyFileSync(
      new URL('../demo/petstore.openapi.yaml', import.meta.url),
      resolve('specs/petstore.openapi.yaml'),
      fs.constants.COPYFILE_EXCL,
    )
  }
  if (seedSamples && (seed || createEnv)) {
    const { data } = scan()
    if (seed) data.collections = samples
    if (createEnv) data.environments = [development]
    save(data)
  }
  return {
    load: () => scan(true).data,
    save: (next: SaveWorkspace) => save(next).revision,
    saveWithFiles: save,
  }
}
