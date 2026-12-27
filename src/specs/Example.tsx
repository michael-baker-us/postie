import { useState, type ReactNode } from 'react'
import { Dropdown } from '../ui/Dropdown'
import { CopyButton, Description } from './Documentation'
import { SchemaTree } from './SchemaTree'
import { payloadText } from './payload'
import { example, entries, object, resolve, text, type Node } from './openapi'

// Keep the preview and the generated request on the same named example.
export function useExample(doc: Node, content: Node, type: string, label: string) {
  const [selected, choose] = useState('')
  const original = object(content[type])
  const values = new Map(
    entries(original.examples)
      .map(([name, ref]) => [name, resolve(doc, ref)] as const)
      .filter(([, item]) => item.value !== undefined),
  )
  const name = values.has(selected) ? selected : values.keys().next().value
  const item = name ? values.get(name) : undefined
  const media = item ? { ...original, example: item.value } : original
  const choices =
    values.size > 1 ? (
      <Dropdown label={label} value={name!} options={[...values.keys()]} change={choose} />
    ) : undefined
  return { media, choices, type, description: item?.description || item?.summary }
}

function Code({ value }: { value: string }) {
  if (value.length > 50000) return <pre>{value}</pre>
  const parts: ReactNode[] = []
  let offset = 0
  for (const m of value.matchAll(
    /"(?:[^"\\]|\\.)*"|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b(?:true|false|null)\b|<\/?[\w:.-]+[^>]*>/g,
  )) {
    parts.push(value.slice(offset, m.index))
    offset = m.index + m[0].length
    const color =
      m[0][0] === '"'
        ? value[offset] === ':'
          ? 'property'
          : 'string'
        : m[0][0] === '<'
          ? 'keyword'
          : 'number'
    parts.push(
      <span key={offset} style={{ color: 'var(--' + color + ')' }}>
        {m[0]}
      </span>,
    )
  }
  return (
    <pre>
      {parts}
      {value.slice(offset)}
    </pre>
  )
}

export function Example({
  doc,
  media,
  response = false,
  choices,
  type = '',
  description,
  model = false,
}: {
  doc: Node
  media: Node
  response?: boolean
  choices?: ReactNode
  type?: string
  description?: string
  model?: boolean
}) {
  const [schema, setSchema] = useState(model)
  const value = example(doc, media, response)
  const showSchema = schema || value === undefined
  const content = showSchema
    ? JSON.stringify(resolve(doc, media.schema), null, 2)
    : payloadText(doc, media, type, value)
  if (!media.schema && value === undefined) return <p>No example provided.</p>
  return (
    <div className="specExample">
      <div className="specLine">
        {media.schema && value !== undefined ? (
          <div className="segmented" role="group" aria-label="Payload view">
            {['Example', 'Schema'].map((name, i) => (
              <button
                key={name}
                aria-pressed={showSchema === !!i}
                className={showSchema === !!i ? 'chosen' : ''}
                onClick={() => setSchema(!!i)}
              >
                {name}
              </button>
            ))}
          </div>
        ) : (
          <strong>{showSchema ? 'Schema' : 'Example'}</strong>
        )}
        {choices}
        {text(media.schema?.$ref) && <code>{media.schema.$ref.split('/').at(-1)}</code>}
        <div className="spacer" />
        <CopyButton label={showSchema ? 'Copy schema' : 'Copy example'} value={content} />
      </div>
      {showSchema ? (
        <>
          <SchemaTree doc={doc} schema={media.schema} />
          <details className="specRaw">
            <summary>Raw schema</summary>
            <Code value={content} />
          </details>
        </>
      ) : (
        <>
          <Description value={description} />
          <Code value={content} />
        </>
      )}
    </div>
  )
}
