import { parseUrl, type Auth, type Entry, type RequestBody, type Row } from '../model.ts'
import { formats, isContentType, prunesBody } from './contentType.ts'

export const isCurl = (text: string) => /^\s*curl(?:\.exe)?(?:\s|$)/i.test(text)

// Read shell-style arguments as text only. In particular, never expand variables,
// run substitutions, or read files referenced by a copied command.
function argumentsFrom(source: string) {
  const text = source.trim().replaceAll('\r\n', '\n')
  const args: string[] = []
  let quote = ''
  let word = ''
  let started = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '\\' && quote !== "'") {
      const next = text[++i]
      if (!next) throw Error('Incomplete cURL escape.')
      if (next === '\n') continue
      if (quote && !'\\`"$'.includes(next)) word += '\\'
      word += next
    } else if (quote) {
      if (char === quote) quote = ''
      else word += char
    } else if (char === '"' || char === "'") {
      quote = char
    } else if (/\s/.test(char)) {
      if (started) args.push(word)
      started = false
      word = ''
      continue
    } else {
      if (';|<>`'.includes(char) || (char === '$' && text[i + 1] === '('))
        throw Error('Paste a single cURL command without shell operators.')
      word += char
    }
    started = true
  }
  if (quote) throw Error('Unclosed quote in cURL command.')
  if (started) args.push(word)
  return args
}

const noFiles = 'cURL file references are not supported. Paste the data directly.'

function requestName(url: string) {
  const [host, ...path] = url
    .split(/[?#]/)[0]
    .replace(/^https?:\/\//i, '')
    .split('/')
  if (
    !host ||
    /[\r\n]/.test(url) ||
    !/^(https?:\/\/|\{\{[^{}]+\}\})/i.test(url) ||
    (!host.includes('{{') && !URL.canParse(url))
  )
    throw Error('Enter an HTTP or HTTPS URL in the cURL command.')
  // Keep credentials and query strings out of tab titles and default filenames.
  return path.filter(Boolean).at(-1) || host.split('@').at(-1)!
}

function rawBody(raw: string, header: Row[], json: boolean, disableType: boolean): RequestBody {
  const type = header.find(isContentType)?.value.split(';')[0].trim().toLowerCase()
  let language = Object.keys(formats).find((key) => formats[key] === type) ?? 'text'
  if (type?.includes('json') || (!type && (json || /^\s*[[{]/.test(raw)))) language = 'json'
  if (type?.includes('xml')) language = 'xml'
  // cURL defaults --data to form encoding, even if the payload looks like JSON.
  if (!type && !disableType && !json)
    header.push({ key: 'Content-Type', value: 'application/x-www-form-urlencoded' })
  return { mode: 'raw', raw, options: { raw: { language } } }
}

export function parseCurl(source: string): Entry {
  if (!isCurl(source)) throw Error('Paste a cURL command.')
  const args = argumentsFrom(source)
  const header: Row[] = []
  const fields: Row[] = []
  const data: string[] = []
  let mode = ''
  let url = ''
  let method = ''
  let auth: Auth | undefined
  let get = false
  let json = false
  let disableType = false

  for (let i = 1; i < args.length; i++) {
    const arg = args[i]
    // Accept both -XPOST and --request=POST as well as separate arguments.
    const attached = arg.match(/^(--[\w-]+)=(.*)$/s) ?? arg.match(/^(-[XHduFbA])(.+)$/s)
    const flag = attached?.[1] ?? arg
    function value() {
      const v = attached?.[2] ?? args[++i]
      if (v === undefined) throw Error('Missing value for cURL option ' + flag + '.')
      return v
    }
    if (flag === '--url' || !arg.startsWith('-')) {
      if (url) throw Error('Import one cURL URL at a time.')
      url = flag === '--url' ? value() : arg
    } else if (flag === '-X' || flag === '--request') {
      method = value().toUpperCase()
      if (!/^[A-Z][A-Z0-9-]*$/.test(method)) throw Error('Invalid cURL request method.')
    } else if (flag === '-I' || flag === '--head') {
      method = 'HEAD'
    } else if (flag === '-G' || flag === '--get') {
      get = true
    } else if (flag === '-H' || flag === '--header') {
      const line = value()
      if (line.startsWith('@')) throw Error(noFiles)
      const colon = line.indexOf(':')
      const key = line.slice(0, colon).trim()
      if (colon < 1 || !key || /\s/.test(key) || /[\r\n]/.test(line))
        throw Error('Use "Name: value" for cURL headers.')
      const content = line.slice(colon + 1).trim()
      if (!content && key.toLowerCase() === 'content-type') disableType = true
      else header.push({ key, value: content })
    } else if (flag === '-u' || flag === '--user') {
      const [username, ...password] = value().split(':')
      auth = {
        type: 'basic',
        basic: [
          { key: 'username', value: username, type: 'string' },
          { key: 'password', value: password.join(':'), type: 'string' },
        ],
      }
    } else if (flag === '-b' || flag === '--cookie') {
      const cookie = value()
      if (!cookie.includes('=')) throw Error(noFiles)
      header.push({ key: 'Cookie', value: cookie })
    } else if (flag === '-A' || flag === '--user-agent') {
      header.push({ key: 'User-Agent', value: value() })
    } else if (['-F', '--form', '--form-string', '--data-urlencode'].includes(flag)) {
      const field = value()
      const index = field.indexOf('=')
      if (index < 1) throw Error('Use name=value for cURL fields.')
      const content = field.slice(index + 1)
      if (['-F', '--form'].includes(flag) && /^[@<]/.test(content)) throw Error(noFiles)
      const next = flag === '--data-urlencode' ? 'urlencoded' : 'formdata'
      if (mode && mode !== next) throw Error('Use one cURL body format at a time.')
      mode = next
      fields.push({ key: field.slice(0, index), value: content, type: 'text' })
    } else if (
      ['-d', '--data', '--data-raw', '--data-ascii', '--data-binary', '--json'].includes(flag)
    ) {
      const raw = value()
      if (flag !== '--data-raw' && raw.startsWith('@')) throw Error(noFiles)
      if (mode && mode !== 'raw') throw Error('Use one cURL body format at a time.')
      mode = 'raw'
      json ||= flag === '--json'
      data.push(raw)
    } else if (
      !/^(--(location|silent|show-error|compressed|globoff|include|verbose)|-[LsSgiv]+)$/.test(arg)
    ) {
      throw Error('Unsupported cURL option: ' + flag)
    }
  }

  const name = requestName(url)
  let body: RequestBody | undefined
  if (json && !header.some((h) => h.key.toLowerCase() === 'accept'))
    header.push({ key: 'Accept', value: formats.json })
  if (get && mode) {
    if (mode === 'formdata') throw Error('Cannot use cURL --get with multipart form data.')
    const query = fields.length
      ? fields.map(({ key, value }) => key + '=' + encodeURIComponent(value)).join('&')
      : data.join('&')
    const [base, ...hash] = url.split('#')
    url = base + (base.includes('?') ? '&' : '?') + query + (hash.length ? '#' + hash.join('#') : '')
  } else if (mode === 'raw') {
    body = rawBody(data.join(json ? '' : '&'), header, json, disableType)
  } else if (mode) {
    body = { mode, [mode]: fields }
  }

  method ||= body ? 'POST' : 'GET'
  const entry: Entry = {
    id: crypto.randomUUID(),
    name,
    request: { url, method, header, auth, body },
    params: parseUrl(url),
  }
  const keepBody = body && prunesBody(method)
  if (disableType || keepBody) {
    entry.protocolProfileBehavior = {
      ...(disableType && { disabledSystemHeaders: { 'content-type': true } }),
      ...(keepBody && { disableBodyPruning: true }),
    }
  }
  return entry
}
