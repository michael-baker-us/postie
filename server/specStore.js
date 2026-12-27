import fs from 'node:fs'
import path from 'node:path'
import { parseSpec, specInfo } from './openapi.js'
import { slug } from './storage.js'

// Keep original text and comments intact. Ordinary collection saves never rewrite specs.
export function specStore(root, { action, source, file }) {
  const dir = path.join(root, 'specs')
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false })
  if (stat && !stat.isDirectory()) throw Error('Invalid specs directory.')
  if (action === 'import') {
    const doc = parseSpec(source)
    const base = slug(doc.info.title)
    let ext = 'yaml'
    try {
      JSON.parse(source)
      ext = 'json'
    } catch {
      /* YAML */
    }
    if (!stat) fs.mkdirSync(dir, { mode: 0o700 })
    for (let i = 1; ; i++) {
      const name = base + (i === 1 ? '' : '-' + i) + '.openapi.' + ext
      try {
        fs.writeFileSync(path.join(dir, name), source, { flag: 'wx', mode: 0o600 })
        return specInfo(name, doc)
      } catch (e) {
        if (e.code !== 'EEXIST') throw e
      }
    }
  }
  // Authorize only files discovered in this workspace. Never accept relative paths or symlinks.
  const names = stat
    ? fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.openapi\.(ya?ml|json)$/i.test(entry.name))
        .map((entry) => entry.name)
    : []
  function read(name) {
    const target = path.join(dir, name)
    if (fs.statSync(target).size > 5 * 1024 * 1024) throw Error('Spec exceeds 5 MB.')
    const source = fs.readFileSync(target, 'utf8')
    return { source, doc: parseSpec(source) }
  }
  if (action === 'list' || action === 'search')
    return names.map((name) => {
      try {
        return specInfo(name, read(name).doc, action === 'search')
      } catch (error) {
        return { file: name, title: name, error: error.message }
      }
    })
  if (!names.includes(file)) throw Error('Spec not found. Refresh the specs list.')
  const current = read(file)
  if (action === 'read') return current
  if (action !== 'delete') throw Error('Unknown spec action.')
  if (source !== current.source) throw Error('Spec changed on disk. Refresh before removing it.')
  fs.unlinkSync(path.join(dir, file))
  return {}
}
