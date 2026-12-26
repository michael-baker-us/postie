import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { samples, development } from './demo.js'

export function slug(name) {
  return (
    name
      .toLowerCase()
      .normalize('NFC')
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .slice(0, 60)
      .replace(/^-|-$/g, '') || 'untitled'
  )
}

function serialize({ collections, environments }) {
  const files = new Map()
  const ids = new Set()
  function visit(entries, dir, type) {
    const names = new Set()
    for (const { item, ...node } of entries) {
      if (!node.name?.trim() || !node.id || ids.has(node.id)) throw Error('Missing name or duplicate ID')
      ids.add(node.id)
      const base = slug(node.name)
      let name = base,
        suffix = 2
      while (names.has(name)) name = base + '-' + suffix++
      names.add(name)
      let file
      if (item) {
        const folder = path.join(dir, name)
        file = path.join(folder, type === 'collection' ? '_collection.json' : '_folder.json')
        node.order = item.map((child) => child.id)
        visit(item, folder, 'item')
      } else {
        if (type !== 'environment' && !node.request) throw Error('Missing request')
        file = path.join(dir, name + (type === 'environment' ? '.environment.json' : '.request.json'))
      }
      files.set(file, JSON.stringify(node, null, 2) + '\n')
    }
  }
  visit(collections, 'collections', 'collection')
  visit(environments, 'environments', 'environment')
  return files
}

export function storage(root, { readOnly = false } = {}) {
  const resolve = (file) => path.join(root, file)
  function scan() {
    const files = new Map()
    function read(file) {
      const text = fs.readFileSync(resolve(file), 'utf8')
      files.set(file, text)
      return JSON.parse(text)
    }
    function load(dir, type) {
      const stat = fs.lstatSync(resolve(dir), { throwIfNoEntry: false })
      if (!stat && type === 'environment' && readOnly) return []
      if (!stat?.isDirectory()) throw Error('Invalid workspace directory ' + resolve(dir))
      const result = []
      for (const entry of fs.readdirSync(resolve(dir), { withFileTypes: true })) {
        const file = path.join(dir, entry.name)
        if (entry.isSymbolicLink()) throw Error('Symlinks are not supported in ' + dir)
        if (entry.isDirectory() && type !== 'environment') {
          const meta = path.join(file, type === 'collection' ? '_collection.json' : '_folder.json')
          if (!fs.existsSync(resolve(meta))) continue
          if (fs.lstatSync(resolve(meta)).isSymbolicLink()) throw Error('Invalid metadata file')
          const { order = [], ...data } = read(meta)
          const positions = new Map(order.map((id, i) => [id, i]))
          const item = load(file, 'item').sort(
            (a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity),
          )
          result.push({ ...data, item })
        } else if (
          entry.isFile() &&
          ((type === 'item' && file.endsWith('.request.json')) ||
            (type === 'environment' && file.endsWith('.environment.json')))
        )
          result.push(read(file))
      }
      return result
    }
    const collections = load('collections', 'collection')
    const environments = load('environments', 'environment')
    const revision = createHash('sha256')
      .update(JSON.stringify([...files].sort()))
      .digest('hex')
    return { files, data: { collections, environments, revision, root } }
  }
  function save(next) {
    const { data, files } = scan()
    if (next.revision !== data.revision)
      throw Error('Workspace changed on disk. Reload before saving to avoid overwriting changes.')
    const updated = serialize(next)
    // Check all destinations before changing anything, including unmanaged directories.
    for (const file of updated.keys()) {
      for (let p = path.dirname(file); p !== '.'; p = path.dirname(p)) {
        const stat = fs.lstatSync(resolve(p), { throwIfNoEntry: false })
        if (stat && !stat.isDirectory()) throw Error('Invalid directory ' + p)
      }
      if (!files.has(file) && fs.lstatSync(resolve(file), { throwIfNoEntry: false }))
        throw Error('File already exists: ' + file)
    }
    for (const [file, text] of updated) {
      if (files.get(file) === text) continue
      const target = resolve(file)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      const tmp = target + '.' + randomUUID() + '.tmp'
      fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 })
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
    return scan().data.revision
  }
  if (readOnly) return { load: () => scan().data }
  const seed = !fs.existsSync(resolve('collections'))
  const createEnv = !fs.existsSync(resolve('environments'))
  for (const dir of ['collections', 'environments']) {
    fs.mkdirSync(resolve(dir), { recursive: true })
    if (!fs.lstatSync(resolve(dir)).isDirectory()) throw Error('Invalid workspace directory')
  }
  if (!fs.existsSync(resolve('.gitignore')))
    fs.writeFileSync(resolve('.gitignore'), 'environments/\n*.tmp\n', { flag: 'wx' })
  if (seed || createEnv) {
    const { data } = scan()
    if (seed) data.collections = samples
    if (createEnv) data.environments = [development]
    save(data)
  }
  return { load: () => scan().data, save }
}
