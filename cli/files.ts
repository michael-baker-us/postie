import { readFileSync, statSync, mkdirSync, renameSync, writeFileSync, rmSync, lstatSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Entry, Row } from '../src/model.ts'
import type { RunDone } from '../shared/contracts.ts'
import type { Options } from './options.ts'

export function readJSON(file: string) {
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    if (error instanceof SyntaxError) throw Error('Invalid JSON in ' + file)
    throw error
  }
}
export function fileInput(name?: string): name is string {
  return !!name && /\.json$/i.test(name) && !!statSync(name, { throwIfNoEntry: false })?.isFile()
}
export function rows(file: string): Row[] {
  const data = readJSON(file)
  const rows = Array.isArray(data) ? data : data?.values
  if (!Array.isArray(rows) || rows.some((r) => !r || typeof r.key !== 'string'))
    throw Error('Expected a list of variables in ' + file)
  return rows.filter((r) => !r.disabled && r.enabled !== false)
}
export function overrides(values?: string[]): Row[] {
  return (values ?? []).map((pair) => {
    const i = pair.indexOf('=')
    if (i < 1 || !pair.slice(0, i).trim()) throw Error('Variable overrides require KEY=VALUE.')
    return { key: pair.slice(0, i), value: pair.slice(i + 1) }
  })
}
export function prepareFiles(paths: string[]) {
  for (const path of paths) {
    if (lstatSync(path, { throwIfNoEntry: false })?.isDirectory())
      throw Error('Expected an output file at ' + path)
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  }
}
export function write(file: string, text: string) {
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, text, { mode: 0o600, flag: 'wx' })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
  return file
}
export async function exportState(
  options: Options,
  collection: Entry,
  environment: Entry | undefined,
  done: RunDone,
) {
  const files: string[] = []
  function save(file: string | undefined, data: unknown) {
    if (file) files.push(write(file, JSON.stringify(data, null, 2) + '\n'))
  }
  save(options['export-cookie-jar'], done.cookies)
  save(options['export-environment'], {
    id: environment?.id,
    name: environment?.name ?? 'Environment',
    _postman_variable_scope: 'environment',
    values: done.values,
  })
  save(options['export-globals'], {
    name: 'Globals',
    _postman_variable_scope: 'globals',
    values: done.globals,
  })
  if (options['export-collection']) {
    const { exportFile } = await import('../server/export.ts')
    save(options['export-collection'], exportFile({ ...collection, variable: done.variables }).data)
  }
  return files
}
