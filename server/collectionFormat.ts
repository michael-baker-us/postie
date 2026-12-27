import type { Entry, Row, Capture } from '../src/model.ts'
import type { Suite } from '../shared/contracts.ts'
import { readPath, resolveCapture } from './resolveCapture.ts'
import sdk from 'postman-collection'
import { randomUUID } from 'node:crypto'

// Collection extensions and SDK fields are preserved verbatim during conversion.
type Document = Record<string, any>
type ImportedRow = Partial<Row> & { enabled?: boolean }
const auth = (value: Document | undefined) =>
  value && (new sdk.RequestAuth(value).toJSON() as Entry['auth'])
const normalize = (rows?: ImportedRow[]): Row[] =>
  (rows || []).map(({ enabled, ...v }) => ({
    ...v,
    key: v.key ?? '',
    value: v.value ?? '',
    ...(enabled === false && { disabled: true }),
  }))

export function importFile(input: unknown, used = new Set<string>()): Entry {
  const json = input as Document
  function unique(id: unknown): string {
    const key = typeof id === 'string' && id && !used.has(id) ? id : randomUUID()
    used.add(key)
    return key
  }
  if (
    Array.isArray(json?.values) &&
    (!json._postman_variable_scope || json._postman_variable_scope === 'environment')
  ) {
    return {
      id: unique(json.id),
      name: json.name || 'Imported environment',
      values: normalize(json.values),
    }
  }
  if (!json?.info?.name || !Array.isArray(json.item))
    throw Error('Select a v2 collection or environment JSON file.')
  function convert(node: Document): Entry {
    const result = { ...node, id: unique(node.id), name: node.name || 'Untitled' }
    if (node.item) return { ...result, auth: auth(node.auth), item: node.item.map(convert) }
    if (!node.request) throw Error('Missing request in ' + result.name)
    const request = typeof node.request === 'string' ? { url: node.request } : node.request
    // A URL can include raw text, components, or both. Parse the
    // literal URL before applying variables so :path placeholders survive.
    const source = request.url || ''
    const url = new sdk.Url(source.raw || source)
    if (source.query) url.query.repopulate(source.query)
    const header =
      typeof request.header === 'string' ? new sdk.Request(request).headers.toJSON() : request.header
    return {
      ...result,
      request: {
        ...request,
        auth: auth(request.auth),
        method: request.method || 'GET',
        header: normalize(header),
        url: url.toString(),
      },
      params: normalize(url.query.toJSON()),
      pathVariables: normalize(source.variable || url.variables.toJSON()),
    }
  }
  const { info, ...rest } = json
  return convert({ ...rest, info, name: info.name, id: info._postman_id })
}

// Compile saved response mappings for both the app runner and v2 exports.
// Use literal keys, never JavaScript expressions from a response or workspace.
function captureEvent(rules: Capture[]) {
  const exec = ['if (pm.response.code >= 200 && pm.response.code < 300) {']
  if (rules.some(({ source }) => source.kind === 'json')) {
    exec.push(
      '  let body',
      '  try { body = pm.response.json() } catch {}',
      ...readPath.toString().split('\n'),
      ...(rules.some(({ source }) => source.kind === 'json' && source.match)
        ? resolveCapture.toString().split('\n')
        : []),
    )
  }
  for (const { source, scope, key } of rules) {
    const target = scope === 'environment' ? 'pm.environment' : 'pm.collectionVariables'
    let read
    if (source.kind === 'json')
      read = source.match
        ? 'resolveCapture(body, ' + JSON.stringify(source) + ').value'
        : 'readPath(body, ' + JSON.stringify(source.path) + ')'
    else if (source.kind === 'header') {
      const header = JSON.stringify(source.header.toLowerCase())
      read =
        'pm.response.headers.all().filter(h => h.key.toLowerCase() === ' +
        header +
        ')[' +
        JSON.stringify(source.index ?? 0) +
        ']?.value'
    } else if (source.kind === 'body') read = 'pm.response.text()'
    else throw Error('Unknown response variable source')
    exec.push(
      '  {',
      '    const value = ' + read,
      '    if (value != null) ' +
        target +
        '.set(' +
        JSON.stringify(key) +
        ', typeof value === "object" ? JSON.stringify(value) : String(value))',
      '  }',
    )
  }
  exec.push('}')
  return { listen: 'test', script: { type: 'text/javascript', exec } }
}

export function toCollectionV2(node: Suite, root = true): Document {
  const { id, name, info, item, request: rawRequest, params, pathVariables, captures, ...other } = node
  if (item) {
    // Keep collection metadata on disk for promotion back to the root. Only
    // the current collection owns the variable scope in a run or export.
    if (!root) delete other.variable
    return {
      ...other,
      id,
      name,
      item: item.map((child) => toCollectionV2(child, false)),
      ...(root && info && { info: { ...info, name, _postman_id: id } }),
    }
  }
  const request = rawRequest!
  if (captures?.length) other.event = [...(other.event || []), captureEvent(captures)]
  // The form encoders otherwise overwrite a custom media type. Keep the
  // runtime in charge of the boundary for standard multipart/form-data.
  const { body } = request
  if (body?.mode === 'formdata' || body?.mode === 'urlencoded') {
    const manual = request.header?.find(
      (h) => !h.disabled && h.key.trim().toLowerCase() === 'content-type',
    )
    if (manual && !(body.mode === 'formdata' && /^multipart\/form-data$/i.test(manual.value.trim()))) {
      const profile = other.protocolProfileBehavior
      other.protocolProfileBehavior = {
        ...profile,
        disabledSystemHeaders: { ...profile?.disabledSystemHeaders, 'content-type': true },
      }
    }
  }
  // The SDK treats unknown raw languages as text/plain. Add CSV only to
  // the execution copy so switching formats never leaves a saved override.
  const profile = other.protocolProfileBehavior
  let header: (Row & { system?: boolean })[] | undefined = request.header
  if (
    body?.mode === 'raw' &&
    body.options?.raw?.language === 'csv' &&
    body.raw &&
    !body.disabled &&
    (profile?.disableBodyPruning || !/^(get|copy|head|purge|unlock)$/i.test(request.method ?? '')) &&
    !profile?.disabledSystemHeaders?.['content-type'] &&
    !header?.some((h) => !h.disabled && h.key.trim().toLowerCase() === 'content-type')
  ) {
    header = [...(header ?? []), { key: 'Content-Type', value: 'text/csv', system: true }]
  }
  const url: Document = new sdk.Url(request.url).toJSON()
  if (params) url.query = params
  if (pathVariables) url.variable = pathVariables
  return { ...other, id, name, request: { ...request, header, url: { raw: request.url, ...url } } }
}
