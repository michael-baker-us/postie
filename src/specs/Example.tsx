import { useState } from 'react'
import { Dropdown } from '../ui/Dropdown'
import { example, entries, object, resolve, text, type Node } from './openapi'

// Keep the preview and the generated request on the same named example.
export function useExample(doc: Node, content: Node, type: string, label: string) {
  const [selected, choose] = useState('')
  const original = object(content[type])
  const values = new Map(
    entries(original.examples)
      .map(([name, ref]) => [name, resolve(doc, ref).value] as const)
      .filter(([, value]) => value !== undefined),
  )
  const name = values.has(selected) ? selected : values.keys().next().value
  const media = name ? { ...original, example: values.get(name) } : original
  const choices =
    values.size > 1 ? (
      <Dropdown label={label} value={name!} options={[...values.keys()]} change={choose} />
    ) : undefined
  return { media, choices }
}

export function Example({
  doc,
  media,
  response = false,
  choices,
}: {
  doc: Node
  media: Node
  response?: boolean
  choices?: React.ReactNode
}) {
  const [schema, setSchema] = useState(false)
  const value = example(doc, media, response)
  const showSchema = schema || value === undefined
  const content = showSchema ? resolve(doc, media.schema) : value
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
      </div>
      <pre>{typeof content === 'string' ? content : JSON.stringify(content, null, 2)}</pre>
    </div>
  )
}
