import { useState } from 'react'
import { Description, MoreDocs } from './Documentation'
import { array, entries, resolve, text, type Node } from './openapi'

const facets = [
  'enum',
  'const',
  'default',
  'example',
  'examples',
  'pattern',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'minProperties',
  'maxProperties',
  'uniqueItems',
  'additionalProperties',
]
const flags = ['readOnly', 'writeOnly', 'nullable', 'deprecated']

export function Constraints({ schema }: { schema: Node }) {
  return (
    <div className="specConstraints">
      {flags
        .filter((key) => schema[key] === true)
        .map((key) => (
          <strong key={key}>{key}</strong>
        ))}
      {facets.map((key) => {
        const value = schema[key]
        if (value === undefined || (key === 'additionalProperties' && typeof value !== 'boolean'))
          return null
        return (
          <span key={key}>
            {key} <code>{JSON.stringify(value)}</code>
          </span>
        )
      })}
      {text(schema.discriminator?.propertyName ?? schema.discriminator) && (
        <span>
          discriminator <code>{text(schema.discriminator?.propertyName ?? schema.discriminator)}</code>
        </span>
      )}
    </div>
  )
}

export function typeName(schema: Node) {
  const type =
    text(schema.type) ||
    array(schema.type).map(text).join(' | ') ||
    (schema.properties
      ? 'object'
      : schema.items
        ? 'array'
        : ['oneOf', 'anyOf', 'allOf'].find((key) => schema[key]) || 'any')
  return type + (text(schema.format) ? ' (' + text(schema.format) + ')' : '')
}

type Props = { doc: Node; schema: Node; name?: string; required?: boolean; depth?: number }

// Mount children only when a model is expanded, including for recursive schemas.
export function SchemaTree({ doc, schema, name, required, depth = 0 }: Props) {
  const [open, setOpen] = useState(depth === 0)
  const model = resolve(doc, schema)
  const fields = entries(model.properties)
  const children: [string, Node][] = []
  if (model.items) children.push(['items', model.items])
  if (typeof model.additionalProperties === 'object')
    children.push(['[key]', model.additionalProperties])
  if (model.not) children.push(['not', model.not])
  for (const key of ['oneOf', 'allOf', 'anyOf', 'prefixItems'])
    array(model[key]).forEach((item, i) => children.push([key + ' ' + (i + 1), item]))
  const expandable = fields.length + children.length > 0 && depth < 24
  const label = (
    <>
      {name && (
        <strong>
          {name}
          {required && <small> *</small>}
        </strong>
      )}
      {text(schema?.$ref) && <code>{schema.$ref.split('/').at(-1)}</code>}
      <span>{typeName(model)}</span>
      {text(model.title)}
    </>
  )
  const body = (
    <>
      <Description value={model.description} />
      <Constraints schema={model} />
      <MoreDocs docs={model.externalDocs} />
      {open && expandable && (
        <div className="specFields">
          {fields.map(([key, value]) => (
            <SchemaTree
              key={'field:' + key}
              doc={doc}
              schema={value}
              name={key}
              depth={depth + 1}
              required={array(model.required).includes(key)}
            />
          ))}
          {children.map(([key, value]) => (
            <SchemaTree key={key} doc={doc} schema={value} name={key} depth={depth + 1} />
          ))}
        </div>
      )}
    </>
  )
  return expandable ? (
    <details className="specModel" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{label}</summary>
      {open && body}
    </details>
  ) : (
    <div className="specModel">
      <div>{label}</div>
      {body}
    </div>
  )
}
