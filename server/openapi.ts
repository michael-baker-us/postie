import type { Node } from '../src/specs/openapi.ts'
import { paths } from './specPaths.ts'
import { parse } from 'yaml'

// Parse data only. Never follow links, load remote references or execute spec extensions.
export function parseSpec(source: unknown): Node {
  if (typeof source !== 'string' || !source.trim()) throw Error('Choose a JSON or YAML specification.')
  if (new TextEncoder().encode(source).length > 5 * 1024 * 1024) throw Error('Specs must be under 5 MB.')
  let doc
  try {
    doc = JSON.parse(source)
  } catch {
    try {
      doc = parse(source, { maxAliasCount: 0, prettyErrors: false })
    } catch (e) {
      throw Error('Cannot read this JSON or YAML document. ' + (e as Error).message)
    }
  }
  if (doc?.swagger === 2) doc.swagger = '2.0'
  if (!/^3\.[012]\.\d+(?:[-+].*)?$/.test(doc?.openapi) && String(doc?.swagger) !== '2.0')
    throw Error('Expected an OpenAPI 3.0, 3.1, 3.2 or Swagger 2.0 document.')
  if (typeof doc.info?.title !== 'string' || !doc.info.title.trim())
    throw Error('The specification needs an info.title.')
  const hooks = doc.webhooks
  const eventsOnly =
    /^3\.[12]\./.test(doc.openapi) && hooks && typeof hooks === 'object' && !Array.isArray(hooks)
  if (
    !(eventsOnly && doc.paths === undefined) &&
    (!doc.paths || typeof doc.paths !== 'object' || Array.isArray(doc.paths))
  )
    throw Error('The specification needs a paths object.')
  return doc
}

export function specInfo(file: string, doc: Node, search = false) {
  const operations = search
    ? [...paths(doc)].map(({ method, path, id, op }) => ({
        method,
        path,
        id,
        title: typeof op.summary === 'string' ? op.summary : id,
        operationId: typeof op.operationId === 'string' ? op.operationId : '',
        tags: Array.isArray(op.tags) ? op.tags.filter((t) => typeof t === 'string').join(' ') : '',
      }))
    : undefined

  return {
    file,
    operations,
    title: doc.info.title.trim(),
    version: String(doc.info.version ?? ''),
    format: String(doc.openapi ?? doc.swagger),
  }
}
