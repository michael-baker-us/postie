import type { Execution, Result, Row } from './model'

export const isDemo = import.meta.env.MODE === 'demo'

export function download(name: string, content: string | Blob) {
  const a = document.createElement('a')
  const blob = typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
async function post(action: string, data: unknown, signal?: AbortSignal) {
  const response = await fetch('/api/' + action, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'X-Postie': 'local' },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw Error((await response.json()).error || response.statusText)
  return response
}
export async function api(action: string, data: unknown = {}) {
  if (isDemo) return (await import('../demo/workspace')).demoApi(action, data)
  return (await post(action, data)).json()
}
export async function run(
  input: Execution | null,
  signal: AbortSignal,
  report: (r: Result) => void,
): Promise<{ values: Row[]; variables: Row[]; cookies: unknown }> {
  if (isDemo) return (await import('../demo/requests')).simulate(input, signal, report)
  const response = await post(input ? 'run' : 'example', input, signal)
  const prefix = Number(response.headers.get('X-Postie-Metadata-Length'))
  if (input?.download && prefix) {
    // Slice the browser-managed Blob so only metadata enters the JS heap as text.
    const data = await response.blob()
    const { result, done } = JSON.parse(await data.slice(0, prefix).text())
    const file = data.slice(prefix, data.size, 'application/octet-stream')
    if (file.size !== result.bytes) throw Error('Incomplete response download')
    signal.throwIfAborted()
    download(result.filename, file)
    report(result)
    return done
  }
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) throw Error('Request ended unexpectedly')
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()!
    for (const line of lines) {
      const message = JSON.parse(line)
      if (message.error) throw Error(message.error)
      if (message.result) report(message.result)
      if (message.done) return message.done
    }
  }
}
