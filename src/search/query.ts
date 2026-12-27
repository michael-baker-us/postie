import type { Entry, RecordLine, Workspace } from '../model'
import type { Profile } from '../runner/profiles'
import type { RequestView } from '../editor/editorTypes'

export const sources = [
  'Requests',
  'Collections',
  'Folders',
  'Environments',
  'Variables',
  'Scripts',
  'Drafts',
  'Tabs',
  'History',
  'Console',
  'Responses',
  'Runners',
  'Specs',
  'Run history',
  'Settings',
] as const
export type Source = (typeof sources)[number]
export type Destination =
  | { kind: 'entry'; id: string; tab?: string; script?: RequestView['script'] }
  | { kind: 'response'; id: string; tab?: string; snapshot?: Entry }
  | { kind: 'history' | 'console'; line: RecordLine }
  | { kind: 'spec'; file: string; operation?: string }
  | { kind: 'runner'; profile: Profile; start?: number }
  | { kind: 'panel'; name: 'settings' | 'themes' | 'shortcuts' | 'workspace'; section?: string }

export type Field = { label: string; text: string; tab?: string }
export type Document = {
  source: Source
  title: string
  path: string
  method?: string
  status?: string
  flags?: string[]
  fields: Field[]
  destination: Destination
}
export type Library = { ws: Workspace; docs: Document[] }
export type Hit = Document & { ws: Workspace; score: number; detail: string }

const filters = ['in', 'method', 'status', 'is', 'workspace'] as const
type Filter = (typeof filters)[number]
export function parseQuery(value: string) {
  const terms: string[] = []
  const qualifiers = new Map<Filter, string[]>()
  for (const match of value.matchAll(/(?:([^\s:"]+):)?(?:"([^"]*)"|(\S+))/g)) {
    const key = match[1]?.toLowerCase() as Filter
    const word = (match[2] ?? match[3]).toLowerCase()
    if (!word) continue
    if (filters.includes(key)) {
      const values = qualifiers.get(key) ?? []
      values.push(word)
      qualifiers.set(key, values)
    } else terms.push(key ? match[0].toLowerCase() : word)
  }
  return { terms, qualifiers }
}

function accepts(doc: Document, ws: Workspace, query: ReturnType<typeof parseQuery>) {
  for (const [key, values] of query.qualifiers) {
    const matches = values.some((value) => {
      if (key === 'workspace') return ws.workspaceName.toLowerCase().includes(value)
      if (key === 'is') return doc.flags?.includes(value)
      if (key === 'in') {
        const source = doc.source.toLowerCase().replace(' ', '-')
        return value.replace(' ', '-') === source || value + 's' === source
      }
      if (key === 'method') return doc.method?.toLowerCase() === value
      return /^\dxx$/.test(value)
        ? doc.status?.startsWith(value[0])
        : doc.status?.toLowerCase() === value
    })
    if (!matches) return false
  }
  return true
}

function excerpt({ label, text }: Field, at: number) {
  const start = Math.max(0, at - 34)
  return (
    label +
    ' · ' +
    (start ? '…' : '') +
    text.slice(start, start + 150).replace(/\s+/g, ' ') +
    (start + 150 < text.length ? '…' : '')
  )
}

// Large responses stay in the browser. Fold a field once and release it with its library.
const lowerCase = new WeakMap<Field, string>()
function folded(field: Field) {
  let value = lowerCase.get(field)
  if (value === undefined) {
    value = field.text.toLowerCase()
    lowerCase.set(field, value)
  }
  return value
}

// Prefer exact titles, then title prefixes, paths and finally matches within a field.
// A query can span multiple fields, e.g. the folder name and a header key.
function match(doc: Document, ws: Workspace, terms: string[]): Hit | undefined {
  if (!terms.length) return { ...doc, ws, score: 0, detail: doc.path }
  const title = doc.title.toLowerCase()
  const meta = [doc.method, doc.status, doc.path, ...(doc.flags ?? [])].join(' ').toLowerCase()
  let score = 0,
    detail = doc.path
  let field: Field | undefined
  for (const word of terms) {
    if (title.includes(word)) {
      score += title === word ? 100 : title.startsWith(word) ? 70 : 45
      continue
    }
    if (meta.includes(word)) {
      score += 20
      continue
    }
    const found = doc.fields.find(
      (f) => folded(f).includes(word) || (f.label !== 'ID' && f.label.toLowerCase() === word),
    )
    if (!found) return
    if (!field) {
      field = found
      detail = excerpt(found, folded(found).indexOf(word))
    }
    score += 10
  }
  const dest = doc.destination
  const destination =
    field?.tab && (dest.kind === 'entry' || dest.kind === 'response')
      ? { ...dest, tab: field.tab }
      : dest
  return { ...doc, ws, score, detail, destination }
}

export function search(libraries: Library[], input: string, filters: Source[]) {
  const query = parseQuery(input)
  const bySource = new Map<Source, Hit[]>(sources.map((source) => [source, []]))
  for (const { ws, docs } of libraries) {
    for (const doc of docs) {
      if (!accepts(doc, ws, query)) continue
      const hit = match(doc, ws, query.terms)
      if (hit) bySource.get(doc.source)!.push(hit)
    }
  }
  const groups = [...bySource].filter(
    ([source, hits]) => hits.length && (!filters.length || filters.includes(source)),
  )
  for (const [, hits] of groups) hits.sort((a, b) => b.score - a.score)
  groups.sort((a, b) => b[1][0].score - a[1][0].score)
  return {
    bySource,
    groups,
    terms: query.terms,
    total: groups.reduce((sum, [, hits]) => sum + hits.length, 0),
  }
}
