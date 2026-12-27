import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { decode, encode } from './yaml.ts'

const stat = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false })

// Follow only managed collection/folder trees. Never convert arbitrary JSON
// fixtures, exports, or files reached through symlinks.
function legacyFiles(root: string) {
  const files: string[] = []
  function add(file: string) {
    if (stat(file)?.isFile()) files.push(file)
  }
  function visit(dir: string, metadata?: string) {
    if (!stat(dir)?.isDirectory()) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory() && metadata) {
        const meta = path.join(file, metadata)
        if (!stat(meta + '.json') && !stat(meta + '.yaml')) continue
        add(meta + '.json')
        visit(file, '_folder')
      } else if (
        entry.isFile() &&
        metadata !== '_collection' &&
        entry.name.endsWith(metadata ? '.request.json' : '.environment.json')
      ) {
        files.push(file)
      }
    }
  }
  add(path.join(root, '_workspace.json'))
  const collections = path.join(root, 'collections')
  if (stat(collections)?.isDirectory()) add(path.join(collections, '_order.json'))
  visit(collections, '_collection')
  visit(path.join(root, 'environments'))
  return files
}

export function upgradeWorkspace(root: string, readOnly?: boolean) {
  const files = legacyFiles(root)
  if (readOnly && files.length) throw Error('Start Postie to upgrade this workspace to YAML first.')
  // Validate everything before writing. An interrupted upgrade can safely
  // resume when both versions exist and have identical data.
  const plan = files.map((file) => {
    const target = file.slice(0, -5) + '.yaml'
    const existing = stat(target)
    let data
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      throw Error('Invalid workspace JSON in ' + file)
    }
    if (existing && !existing.isFile()) throw Error('Invalid migration target: ' + target)
    const text = existing ? fs.readFileSync(target, 'utf8') : encode(data)
    if (!isDeepStrictEqual(data, decode(text, target)))
      throw Error('Cannot migrate ' + file + ': content differs in ' + target)
    return { file, target, text, existing }
  })
  for (const { target, text, existing } of plan) {
    if (!existing) fs.writeFileSync(target, text, { flag: 'wx', mode: 0o600 })
  }
  for (const { file } of plan) fs.unlinkSync(file)
}
