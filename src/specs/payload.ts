import { entries, resolve, text, type Node } from './openapi'

const escape = (v: unknown) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const xmlName = (value: string) => (/^[a-zA-Z_][\w.:-]*$/.test(value) ? value : 'item')

// OpenAPI's XML metadata controls wrapper names, namespaces and attributes.
function xml(doc: Node, schema: Node, value: unknown, key = '', indent = ''): string {
  const model = resolve(doc, schema)
  const meta = model.xml
  const prefix = text(meta?.prefix)
  const name = xmlName(
    (prefix ? prefix + ':' : '') +
      (text(meta?.name) || key || text(schema?.$ref).split('/').at(-1) || 'root'),
  )
  const nested = indent + '  '
  let attrs = text(meta?.namespace)
    ? ' xmlns' + (prefix ? ':' + xmlName(prefix) : '') + '="' + escape(meta.namespace) + '"'
    : ''
  const children: string[] = []
  if (Array.isArray(value)) {
    const rows = value.map((item) =>
      xml(doc, model.items, item, key, meta?.wrapped || !key ? nested : indent),
    )
    if (!meta?.wrapped && key) return rows.join('\n')
    children.push(...rows)
  } else if (value && typeof value === 'object') {
    for (const [prop, child] of entries(value)) {
      const field = model.properties?.[prop]
      const config = resolve(doc, field).xml
      if (config?.attribute)
        attrs += ' ' + xmlName(text(config.name) || prop) + '="' + escape(child) + '"'
      else children.push(xml(doc, field, child, prop, nested))
    }
  } else return indent + '<' + name + attrs + '>' + escape(value) + '</' + name + '>'
  return indent + '<' + name + attrs + '>\n' + children.join('\n') + '\n' + indent + '</' + name + '>'
}

export function payloadText(doc: Node, media: Node, type: string, value: unknown) {
  if (value === undefined) return ''
  if (type.includes('json')) return JSON.stringify(value, null, 2)
  if (typeof value === 'string') return value
  if (type.includes('xml')) return xml(doc, media.schema, value)
  if (type === 'application/x-www-form-urlencoded')
    return new URLSearchParams(
      entries(value).map(([key, item]) => [
        key,
        typeof item === 'object' ? JSON.stringify(item) : String(item),
      ]),
    ).toString()
  return JSON.stringify(value, null, 2)
}
