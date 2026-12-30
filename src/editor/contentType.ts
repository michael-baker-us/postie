import type { Entry, Row } from '../model'

export const formats: Record<string, string> = {
  json: 'application/json',
  text: 'text/plain',
  csv: 'text/csv',
  javascript: 'application/javascript',
  xml: 'application/xml',
  html: 'text/html',
}

export function isContentType(header: Row) {
  return header.key.trim().toLowerCase() === 'content-type'
}

export function prunesBody(method: string) {
  return ['get', 'copy', 'head', 'purge', 'unlock'].includes(method.toLowerCase())
}

// Preview the runtime's implicit header. It must stay out of the user's header list,
// especially for multipart bodies whose boundary is chosen by the runtime.
export function contentType(entry: Entry) {
  const body = entry.request?.body
  const manual = entry.request?.header.find((h) => isContentType(h) && !h.disabled)
  const disabled = !!entry.protocolProfileBehavior?.disabledSystemHeaders?.['content-type']
  let auto = ''
  if (body && !body.disabled) {
    switch (body.mode) {
      case 'raw':
        auto = formats[body.options?.raw?.language ?? 'text'] ?? formats.text
        break
      case 'urlencoded':
        auto = 'application/x-www-form-urlencoded'
        break
      case 'formdata':
        auto = 'multipart/form-data'
        break
      case 'graphql':
        auto = formats.json
        break
    }
  }
  const method = entry.request?.method || ''
  const pruned = prunesBody(method) && !entry.protocolProfileBehavior?.disableBodyPruning
  const empty =
    body?.mode === 'raw'
      ? !body.raw
      : body &&
        ['formdata', 'urlencoded'].includes(body.mode) &&
        !body[body.mode]?.some((r: Row) => !r.disabled)
  const omitted = pruned ? 'Body omitted for ' + method.toUpperCase() : empty ? 'Empty body' : ''
  return { auto, manual, disabled, omitted }
}

// Resolve only local environment values. Never execute scripts or generate new
// dynamic values just to preview a snippet.
function snippetResolver(environment: Entry, origin: string) {
  const values = new Map([['postieOrigin', origin]])
  for (const row of environment.values ?? []) {
    if (row.key && !row.disabled) values.set(row.key, String(row.value ?? ''))
  }

  const stack = new Set<string>()
  // Bound expansion even for imported variables that refer to each other repeatedly.
  let budget = 10000
  function resolve(text: string): string {
    return text.replace(/\{\{([^{}\r\n]+)\}\}/g, (token, key) => {
      const value = values.get(key)
      if (value === undefined || stack.has(key) || stack.size >= 32 || --budget < 0) return token
      stack.add(key)
      const expanded = resolve(value)
      stack.delete(key)
      return expanded
    })
  }
  return resolve
}

export function curlCommand(entry: Entry, environment?: Entry, origin = '') {
  const req = entry.request!
  const { auto, manual, disabled, omitted } = contentType(entry)
  const resolve = environment ? snippetResolver(environment, origin) : (s: string) => s
  // Quote after substitution so apostrophes in values cannot end a shell argument.
  const quote = (s: string) => "'" + resolve(s).replaceAll("'", "'\\''") + "'"
  const parts = ['curl --request ' + req.method, '--url ' + quote(req.url)]
  for (const h of req.header) if (!h.disabled) parts.push('--header ' + quote(h.key + ': ' + h.value))
  const body = req.body
  if (body && !body.disabled && !omitted) {
    if (!manual && auto && disabled) parts.push("--header 'Content-Type:'")
    if (body.mode === 'raw' && body.raw) {
      if (!manual && !disabled) parts.push('--header ' + quote('Content-Type: ' + auto))
      parts.push('--data-raw ' + quote(body.raw))
    }
    if (body.mode === 'formdata' || body.mode === 'urlencoded') {
      const flag = body.mode === 'formdata' ? '--form-string ' : '--data-urlencode '
      for (const row of body[body.mode] ?? [])
        if (!row.disabled && row.type !== 'file') parts.push(flag + quote(row.key + '=' + row.value))
    }
  }
  return parts.join(' \\\n  ')
}
