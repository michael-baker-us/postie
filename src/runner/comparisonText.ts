import { encode } from '../../server/yaml.js'
import type { Entry } from '../model'
import { hidden, mask, sensitive } from '../redaction'
import type { ComparableRun, Item } from './changes'

export type RunSource = { entry: Entry; commit?: string }
export type SourceReader = (id: string, versions: string[]) => Promise<Record<string, RunSource>>

// Preserve the original spacing unless a JSON payload needs masking.
function payload(raw: string) {
  try {
    const parsed = JSON.parse(raw)
    const masked = printable(parsed)
    if (JSON.stringify(parsed) !== JSON.stringify(masked)) return JSON.stringify(masked, null, 2)
  } catch {
    // Raw bodies also include XML, CSV and templated text.
  }
  return mask(raw)
}

// Use the same YAML representation as workspace files. Keep credential fields
// out of the view, including when a previously committed value is selected.
function printable(value: unknown, variables = false): unknown {
  if (typeof value === 'string') return mask(value)
  if (Array.isArray(value)) return value.map((v) => printable(v, variables))
  if (!value || typeof value !== 'object') return value
  const row = value as Record<string, unknown>
  const hide = variables || row.secret || row.type === 'secret' || sensitive.test(String(row.key ?? ''))
  return Object.fromEntries(
    Object.entries(row).map(([key, child]) => {
      if (key === 'auth' || (key === 'value' && hide) || (key !== 'key' && sensitive.test(key)))
        return [key, hidden]
      if (key === 'raw' && row.mode === 'raw' && typeof child === 'string') return [key, payload(child)]
      return [key, printable(child, key === 'variable')]
    }),
  )
}

function location(tree: Item[], item: Item, fields: string[]) {
  const parents = new Map(tree.map((node) => [node.id, node]))
  const path = []
  let parent = parents.get(item.parent)
  while (parent && path.length < tree.length) {
    path.unshift(parent.name)
    parent = parents.get(parent.parent)
  }
  const lines = path.length ? ['# ' + path.join(' / ')] : []
  if (fields.includes('Reordered')) {
    const siblings = tree.filter((node) => node.parent === item.parent)
    lines.push('# Position ' + (siblings.indexOf(item) + 1))
  }
  return lines
}

export function comparisonText(
  before: ComparableRun,
  after: ComparableRun,
  id: string,
  fields: string[],
  sources: Record<string, RunSource>,
) {
  const runs = [before, after]
  const items = runs.map((run) => run.tree.find((item) => item.id === id))
  const pair = runs.map((run) => sources[run.version ?? ''])
  const complete = items.every((item, i) => !item || pair[i])
  function text(i: number, source: boolean) {
    const item = items[i]
    if (!item) return ''
    const lines = location(runs[i].tree, item, fields)
    if (source) {
      const { item: children, id: _, ...node } = pair[i].entry
      node.name = item.name
      lines.push(encode(printable(node) as object).trimEnd())
    } else {
      lines.push('Type: ' + item.kind, 'Name: ' + item.name)
      if (item.method) lines.push('Method: ' + item.method)
      for (const field of Object.keys(item.fields).sort()) {
        const other = items[1 - i]?.fields[field]
        const changed = other && other !== item.fields[field]
        lines.push(field + ': ' + (changed ? (i ? '[updated value]' : '[previous value]') : '[hidden]'))
      }
    }
    return lines.join('\n')
  }
  if (complete) {
    const oldText = text(0, true)
    const newText = text(1, true)
    if (oldText !== newText) return { before: oldText, after: newText, source: true }
  }
  return { before: text(0, false), after: text(1, false), source: false }
}
