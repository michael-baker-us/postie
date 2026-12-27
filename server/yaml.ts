import { parse, Scalar, stringify } from 'yaml'

// Store the editor's script lines as one readable block. Keep imported exec
// strings and unusual arrays intact so JSON exports retain their original shape.
export function encode(value: object) {
  const { event } = value as { event?: { script?: { source?: string; exec?: unknown } }[] }
  if (Array.isArray(event)) {
    const events = structuredClone(event)
    value = { ...value, event: events }
    for (const { script } of events) {
      if (!script) continue
      const lines = script.exec
      if (
        Array.isArray(lines) &&
        lines.length &&
        !Object.hasOwn(script, 'source') &&
        lines.every((line) => typeof line === 'string' && !line.includes('\n'))
      ) {
        script.source = lines.join('\n')
        delete script.exec
      }
    }
  }
  return stringify(value, preserveWhitespace, {
    lineWidth: 0,
    aliasDuplicateObjects: false,
    doubleQuotedAsJSON: true,
  })
}

export function decode<T = unknown>(text: string, file: string): T {
  let value
  try {
    value = parse(text, { prettyErrors: false })
  } catch (error) {
    throw Error('Invalid YAML in ' + file + ': ' + (error as Error).message)
  }
  if (Array.isArray(value?.event)) {
    for (const { script } of value.event) {
      if (typeof script?.source === 'string' && !Object.hasOwn(script, 'exec')) {
        script.exec = script.source.split('\n')
        delete script.source
      }
    }
  }
  return value
}

// YAML infers block indentation from content. In whitespace-only bodies
// this can consume spaces that belong to the payload.
function preserveWhitespace(key: unknown, value: unknown) {
  if (typeof value !== 'string' || !value.includes('\n') || value.trim()) return value
  const scalar = new Scalar(value)
  scalar.type = Scalar.QUOTE_DOUBLE
  return scalar
}
