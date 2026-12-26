import { readPath, resolveCapture } from './resolveCapture.js'
import sdk from 'postman-collection'
import { randomUUID } from 'node:crypto'

const auth = (value) => value && new sdk.RequestAuth(value).toJSON()
const normalize = (rows) =>
  (rows || []).map(({ enabled, ...v }) => ({
    ...v,
    key: v.key ?? '',
    value: v.value ?? '',
    ...(enabled === false && { disabled: true }),
  }))

export function importFile(json, used = new Set()) {
  function unique(id) {
    if (typeof id !== 'string' || !id || used.has(id)) id = randomUUID()
    used.add(id)
    return id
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
    throw Error('Select a Postman v2 collection or environment JSON file.')
  function convert(node) {
    const result = { ...node, id: unique(node.id), name: node.name || 'Untitled' }
    if (node.item) return { ...result, auth: auth(node.auth), item: node.item.map(convert) }
    if (!node.request) throw Error('Missing request in ' + result.name)
    const request = typeof node.request === 'string' ? { url: node.request } : node.request
    // Postman can export raw alone, components alone, or both. Parse the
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

// Compile saved response mappings for both the app runner and Postman exports.
// Use literal keys, never JavaScript expressions from a response or workspace.
function captureEvent(rules) {
  const exec = ['if (pm.response.code >= 200 && pm.response.code < 300) {']
  if (rules.some(({ source }) => source.kind === 'json')) {
    exec.push(
      '  let body',
      '  try { body = pm.response.json() } catch {}',
      ...readPath.toString().split('\n'),
      ...(rules.some(({ source }) => source.match) ? resolveCapture.toString().split('\n') : []),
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

export function toPostman(node, root = true) {
  const { id, name, info, item, request, params, pathVariables, captures, ...other } = node
  if (item) {
    // Keep collection metadata on disk for promotion back to the root. Only
    // the current collection owns the variable scope in a run or export.
    if (!root) delete other.variable
    return {
      ...other,
      id,
      name,
      item: item.map((child) => toPostman(child, false)),
      ...(root && info && { info: { ...info, name, _postman_id: id } }),
    }
  }
  if (captures?.length) other.event = [...(other.event || []), captureEvent(captures)]
  // The form encoders otherwise overwrite a custom media type. Keep the
  // runtime in charge of the boundary for standard multipart/form-data.
  if (['formdata', 'urlencoded'].includes(request.body?.mode)) {
    const manual = request.header?.find(
      (h) => !h.disabled && h.key.trim().toLowerCase() === 'content-type',
    )
    if (
      manual &&
      !(request.body.mode === 'formdata' && /^multipart\/form-data$/i.test(manual.value.trim()))
    ) {
      const profile = other.protocolProfileBehavior
      other.protocolProfileBehavior = {
        ...profile,
        disabledSystemHeaders: { ...profile?.disabledSystemHeaders, 'content-type': true },
      }
    }
  }
  // The SDK treats unknown raw languages as text/plain. Add CSV only to
  // the execution copy so switching formats never leaves a saved override.
  const { body } = request
  const profile = other.protocolProfileBehavior
  let header = request.header
  if (
    body?.mode === 'raw' &&
    body.options?.raw?.language === 'csv' &&
    body.raw &&
    !body.disabled &&
    (profile?.disableBodyPruning || !/^(get|copy|head|purge|unlock)$/i.test(request.method)) &&
    !profile?.disabledSystemHeaders?.['content-type'] &&
    !header?.some((h) => !h.disabled && h.key.trim().toLowerCase() === 'content-type')
  ) {
    header = [...(header ?? []), { key: 'Content-Type', value: 'text/csv', system: true }]
  }
  const url = new sdk.Url(request.url).toJSON()
  if (params) url.query = params
  if (pathVariables) url.variable = pathVariables
  return { ...other, id, name, request: { ...request, header, url: { raw: request.url, ...url } } }
}
