import { hidden, mask, sensitive } from '../redaction'
import { contentType } from '../editor/contentType'
import { description, flatten, type Entry, type Row, type Workspace } from '../model'
import type { Session } from '../app/session'
import type { Profile } from '../runner/profiles'
import type { HistoryRun } from '../runner/changes'
import { tabIds, type TabState } from '../tabs/tabGroups'
import type { Document, Field, Library } from './query'

export type LocalData = Partial<
  Pick<
    Session,
    'drafts' | 'unsaved' | 'history' | 'results' | 'variables' | 'tabs' | 'tools' | 'historyEntries'
  >
>
export type SavedRun = {
  profile: Profile
  file?: string
  runs: Pick<HistoryRun, 'state' | 'start' | 'duration' | 'total' | 'iterations'>[]
}

function value(row: Row) {
  return row.secret || row.type === 'secret' || sensitive.test(row.key) ? '' : String(row.value ?? '')
}
function rows(label: string, list: Row[] = [], tab = label): Field[] {
  return list.map((r) => ({
    label,
    text: [r.key, value(r), description(r)].filter(Boolean).join(' '),
    tab,
  }))
}
function payload(entry: Entry): Field[] {
  const body = entry.request?.body
  if (!body) return []
  if (body.mode === 'formdata' || body.mode === 'urlencoded') return rows('Body', body[body.mode])
  return [{ label: 'Body', tab: 'Body', text: String(body.raw ?? JSON.stringify(body.graphql ?? {})) }]
}
function requestFields(n: Entry): Field[] {
  const r = n.request
  const fields = r
    ? [
        { label: 'URL', text: r.url },
        ...rows('Params', n.params),
        ...rows('Path variables', n.pathVariables, 'Params'),
        ...rows('Headers', r.header),
        ...payload(n),
      ]
    : []
  if (r?.body) {
    const { auto, manual, disabled } = contentType(n)
    if (auto && !manual && !disabled)
      fields.push({ label: 'Headers', text: 'Content-Type ' + auto, tab: 'Headers' })
  }
  const auth = r?.auth ?? n.auth
  if (auth) fields.push({ label: 'Authorization', text: auth.type, tab: 'Authorization' })
  return fields
}

function flagsFor(tabs: TabState) {
  const flags = new Map<string, string[]>()
  for (const [list, pinned] of [
    [tabs.pinned, true],
    [tabs.tabs, false],
  ] as const)
    for (const item of list)
      for (const id of tabIds([item])) {
        const labels = ['open']
        if (pinned) labels.push('pinned')
        if (tabs.previewIds?.includes(id)) labels.push('preview')
        if (typeof item !== 'string') labels.push('grouped', item.name)
        flags.set(id, labels)
      }
  return flags
}

export function workspaceDocuments(ws: Workspace, local: LocalData): Library {
  const docs: Document[] = []
  const { drafts = {}, tabs = { pinned: [], tabs: [] }, results = {}, history = [], variables } = local
  const flags = flagsFor(tabs)
  const entries = flatten([...ws.collections, ...ws.environments])
  const secrets = new Set<string>()
  function remember(rows: Row[] = []) {
    for (const row of rows)
      if (row.value && (row.secret || row.type === 'secret')) secrets.add(String(row.value))
  }
  const saved = new Map(entries.map((info) => [info.node.id, info]))
  function index(n: Entry, parents: Entry[], draft = false) {
    const id = n.id,
      method = n.request?.method
    const names = parents.map((p) => p.name)
    const path = names.join(' / ')
    const owner = [...names, n.name].join(' / ')
    const labels = [...(flags.get(id) ?? [])]
    if (draft && (local.unsaved?.has(id) ?? true)) labels.push('unsaved')
    const destination = { kind: 'entry' as const, id }
    const source = draft
      ? 'Drafts'
      : n.values
        ? 'Environments'
        : n.request
          ? 'Requests'
          : parents.length
            ? 'Folders'
            : 'Collections'
    remember(n.values)
    remember(n.variable)
    remember(variables?.get(id))
    const fields = requestFields(n)
    for (const part of [n, n.request, n.info]) {
      const note = part?.description
      if (note)
        fields.push({ label: 'Description', text: typeof note === 'string' ? note : note.content })
    }
    const file = ws.sourceFiles?.[id]
    if (!draft && typeof file === 'string') fields.push({ label: 'File', text: file })
    fields.push({ label: 'ID', text: id })
    const url = n.request?.url
    const base: Document = {
      source,
      title: n.name,
      method,
      flags: labels,
      fields,
      path: path || url || ws.workspaceName,
      destination,
    }
    docs.push(base)
    if (!draft && drafts[id]) return
    if (labels.includes('open'))
      docs.push({
        ...base,
        source: 'Tabs',
        path: [...labels.filter((f) => f !== 'open'), path].filter(Boolean).join(' · ') || 'Open tab',
      })
    for (const row of n.values ?? variables?.get(id) ?? n.variable ?? []) {
      if (!row.key) continue
      docs.push({
        source: 'Variables',
        title: row.key,
        path: owner,
        fields: rows('Value', [row], 'Variables'),
        flags: labels,
        destination: { ...destination, tab: 'Variables' },
      })
    }
    for (const event of n.event ?? []) {
      const phase = event.listen === 'test' ? 'Post-response' : 'Pre-request'
      const exec = event.script?.exec ?? ''
      docs.push({
        ...base,
        source: 'Scripts',
        path: owner + ' · ' + phase,
        fields: [{ label: phase, text: Array.isArray(exec) ? exec.join('\n') : String(exec) }],
        destination: {
          ...destination,
          tab: 'Scripts',
          script: event.listen === 'test' ? 'test' : 'prerequest',
        },
      })
    }
    for (const capture of n.captures ?? [])
      docs.push({
        ...base,
        source: 'Scripts',
        title: capture.key,
        path: owner + ' · Capture',
        fields: [{ label: 'Capture', text: JSON.stringify(capture.source) }],
        destination: { ...destination, tab: 'Scripts', script: 'test' },
      })
  }
  for (const { node, parents } of entries) index(node, parents)
  for (const n of Object.values(drafts)) index(n, saved.get(n.id)?.parents ?? [], true)
  for (const { id, name, kind } of Object.values(local.tools ?? {})) {
    docs.push({
      source: 'Tabs',
      title: name,
      path: kind,
      flags: flags.get(id) ?? [],
      fields: [],
      destination: { kind: 'entry', id },
    })
  }
  for (const [id, entry] of Object.entries(local.historyEntries ?? {})) {
    if (!drafts[id])
      docs.push({
        source: 'Tabs',
        title: entry.name,
        path: 'History',
        method: entry.request?.method,
        flags: flags.get(id) ?? [],
        fields: requestFields(entry),
        destination: { kind: 'entry', id },
      })
  }
  for (const line of history) {
    const { method, code, name, ms } = line
    const status = String(code ?? 'Error')
    const path = line.url ?? line.snapshot.request?.url
    const timing = Number.isFinite(ms) ? ms + ' ms' : ''
    const base = {
      title: name,
      method,
      status,
      path: [timing, path].filter(Boolean).join(' · '),
      flags: timing ? [ms + 'ms'] : [],
    }
    docs.push({
      ...base,
      source: 'History',
      fields: [...requestFields(line.snapshot), { label: 'Error', text: line.error ?? '' }],
      destination: { kind: 'history', line },
    })
    docs.push({
      ...base,
      source: 'Console',
      fields: [
        { label: 'Timing', text: timing },
        { label: 'Log', text: line.logs.join('\n') },
        { label: 'Error', text: line.error ?? '' },
      ],
      destination: { kind: 'console', line },
    })
  }
  for (const r of Object.values(results)) {
    // A newly opened History tab can share the same response as its source.
    if (r.snapshot && r.id !== r.snapshot.id && results[r.snapshot.id]?.snapshot === r.snapshot) continue
    const snapshot = history.find(
      (h) => h.id === r.id && (!r.snapshot || h.snapshot === r.snapshot),
    )?.snapshot
    if (!saved.has(r.id) && !drafts[r.id] && !local.historyEntries?.[r.id] && !snapshot) continue
    docs.push({
      source: 'Responses',
      title: r.name,
      method: r.method,
      status: r.skipped ? 'Skipped' : String(r.code ?? 'Error'),
      path: r.url ?? snapshot?.request?.url ?? '',
      fields: [
        { label: 'Body', text: r.body ?? '', tab: 'Body' },
        ...rows('Headers', r.headers),
        { label: 'Status', text: r.status ?? '' },
        { label: 'Error', text: r.error ?? '', tab: 'Test Results' },
        ...r.tests.map((t) => ({
          label: 'Test',
          text: [t.name, t.error, t.skipped ? 'skipped' : t.passed ? 'passed' : 'failed'].join(' '),
          tab: 'Test Results',
        })),
      ],
      destination: { kind: 'response', id: r.id, tab: 'Body', snapshot },
    })
  }
  // A script can echo a marked variable into a URL, log line or response.
  function redact(text = '') {
    for (const secret of secrets) text = text.replaceAll(secret, hidden)
    return mask(text).replace(
      /("(?:password|token|secret|api[-_]?key|access_token|refresh_token)"\s*:\s*)"(?:[^"\\]|\\.)*"/gi,
      '$1"' + hidden + '"',
    )
  }
  for (const doc of docs) {
    doc.path = redact(doc.path)
    for (const field of doc.fields) field.text = redact(field.text)
  }
  return { ws, docs }
}

export function runnerDocuments(ws: Workspace, profiles: SavedRun[]): Library {
  const names = new Map(
    flatten([...ws.collections, ...ws.environments]).map(({ node }) => [node.id, node.name]),
  )
  const docs: Document[] = []
  for (const { profile, file, runs } of profiles) {
    const path = [profile.collectionId, profile.folderId, profile.envId]
      .map((id) => names.get(id))
      .filter(Boolean)
      .join(' / ')
    const destination = { kind: 'runner' as const, profile }
    docs.push({
      source: 'Runners',
      title: profile.name,
      path,
      fields: [
        { label: 'Data file', text: profile.fileName },
        ...(file ? [{ label: 'File', text: file }] : []),
        { label: 'Requests', text: profile.selected.map((id) => names.get(id)).join(' ') },
        {
          label: 'Configuration',
          text: profile.iterations + ' iterations ' + profile.delay + ' ms delay',
        },
      ],
      destination,
    })
    runs.forEach(({ start, total, state, duration, iterations }, i) => {
      const date = new Date(start)
      docs.push({
        source: 'Run history',
        title: profile.name + ' · #' + (runs.length - i),
        status: state,
        path: date.toLocaleString() + ' · ' + duration + ' ms · ' + path,
        fields: [
          {
            label: 'Summary',
            text: [
              date.toISOString(),
              iterations + ' iterations',
              total.tests + ' tests',
              total.failures + ' failures',
              'p95 ' + total.p95 + ' ms',
            ].join(' · '),
          },
        ],
        destination: { ...destination, start },
      })
    })
  }
  return { ws, docs }
}
