import { parseUrl, type Entry, type Row } from '../model'

// Compare JSON data without serializing large bodies or walking shared subtrees.
// A missing property and an undefined property save identically.
function sameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => sameData(value, b[index]))
    )
  }
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if (!sameData(left[key], right[key])) return false
  }
  return true
}

function rows(list: Row[] = []) {
  if (!Array.isArray(list)) return list
  return list.map((row) => ({
    description: '',
    disabled: false,
    type: 'default',
    ...row,
  }))
}

// Editors can materialize implicit defaults when a control is toggled back.
// Compare those defaults without rewriting the saved or working entry.
function editable(entry: Entry) {
  const { request, protocolProfileBehavior: profile } = entry
  const body = request?.body
  return {
    ...entry,
    item: undefined, // Children are saved and edited independently.
    event: entry.event ?? [],
    captures: entry.captures ?? [],
    variable: rows(entry.variable),
    values: rows(entry.values),
    params: rows(entry.params ?? parseUrl(request?.url ?? '')),
    protocolProfileBehavior: {
      ...profile,
      disabledSystemHeaders: { 'content-type': false, ...profile?.disabledSystemHeaders },
    },
    request: request && {
      ...request,
      header: rows(request.header),
      body: body && {
        raw: '',
        ...body,
        formdata: rows(body.formdata),
        urlencoded: rows(body.urlencoded),
      },
    },
  }
}

export function sameEntry(left: Entry, right: Entry) {
  if (left === right) return true
  // Avoid normalizing tables for each keystroke in a URL or payload.
  if (left.request?.url !== right.request?.url) return false
  if ((left.request?.body?.raw ?? '') !== (right.request?.body?.raw ?? '')) return false
  return sameData(editable(left), editable(right))
}
