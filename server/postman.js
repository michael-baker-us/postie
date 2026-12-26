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

export function toPostman(node) {
  const { id, name, info, item, request, params, pathVariables, ...other } = node
  if (item)
    return {
      ...other,
      id,
      name,
      item: item.map(toPostman),
      ...(info && { info: { ...info, name, _postman_id: id } }),
    }
  const url = new sdk.Url(request.url).toJSON()
  if (params) url.query = params
  if (pathVariables) url.variable = pathVariables
  return { ...other, id, name, request: { ...request, url: { raw: request.url, ...url } } }
}
