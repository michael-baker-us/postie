import { createHash } from 'node:crypto'

// YAML key order is cosmetic. Array order matters for requests, rows and scripts.
function fingerprint(value) {
  const json = JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((key) => [key, v[key]]),
        )
      : v,
  )
  return createHash('sha256').update(json).digest('base64url')
}

export function collectionVersion(source) {
  const tree = []
  function visit(node, parent) {
    const {
      id,
      name,
      item,
      request = {},
      event = [],
      auth,
      variable,
      captures,
      params,
      pathVariables,
      protocolProfileBehavior,
      description,
      ...metadata
    } = node
    const { method, url, header, body, auth: requestAuth, ...options } = request
    // Imported requests sometimes use the full URL as their display name.
    const title = /:\/\/|\{\{|^\//.test(name) ? 'Hidden name' : name
    const verb = /^[A-Z]{1,16}$/.test(method) ? method : undefined
    const fields = {}
    function track(label, value) {
      if (value !== undefined && !(Array.isArray(value) && !value.length))
        fields[label] = fingerprint(value)
    }
    if (title !== name) track('Name', name)
    if (verb !== method) track('Method', method)
    track('URL', url)
    track('Headers', header)
    track('Body', body)
    if (auth || requestAuth) track('Authorization', { auth, requestAuth })
    track('Variables', variable)
    track('Query params', params)
    track('Path variables', pathVariables)
    track('Captures', captures)
    track('Settings', protocolProfileBehavior)
    track('Description', description)
    track(
      'Pre-request script',
      event.filter((e) => e.listen === 'prerequest'),
    )
    track(
      'Post-response script',
      event.filter((e) => e.listen === 'test'),
    )
    track(
      'Other scripts',
      event.filter((e) => !['prerequest', 'test'].includes(e.listen)),
    )
    if (Object.keys(metadata).length || Object.keys(options).length)
      track('Metadata', { metadata, options })
    const kind = !parent ? 'Collection' : item ? 'Folder' : 'Request'
    tree.push({ id, parent, kind, name: title, method: verb, fields })
    for (const child of item ?? []) visit(child, id)
  }
  visit(source, '')
  return { version: fingerprint(tree), tree }
}
