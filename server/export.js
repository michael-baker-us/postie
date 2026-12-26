import { toCollectionV2 } from './collectionFormat.js'
import { slug } from './storage.js'
import { globals } from './variables.js'

const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'

// Standalone files have no Postie globals. Include only those referenced by
// this file. The CLI wrapper supplies actual globals via Newman instead.
function portableVariables(node, rows, origin) {
  if (!origin) return rows
  const source = JSON.stringify(node)
  const defaults = globals(origin).filter(
    ({ key }) => source.includes('{{' + key + '}}') && !rows.some((v) => v.key === key && !v.disabled),
  )
  return [...defaults, ...rows]
}

export function exportFile(node, origin) {
  const base = slug(node.name)
  if (node.values) {
    const values = portableVariables(node, node.values, origin)
    return {
      filename: base + '.postie_environment.json',
      data: {
        id: node.id,
        name: node.name,
        _postman_variable_scope: 'environment',
        // Newman reads disabled. Environment exports also use enabled.
        values: values.map((v) => ({ ...v, enabled: !v.disabled })),
      },
    }
  }
  const { id, name, info, ...collection } = toCollectionV2(node)
  const variable = portableVariables(node, collection.variable || [], origin)
  return {
    filename: base + '.postie_collection.json',
    data: {
      info: { ...info, name, _postman_id: id, schema },
      ...collection,
      ...(variable.length && { variable }),
    },
  }
}
