import { ChevronDown, BookmarkPlus, SquareArrowOutUpRight } from 'lucide-react'
import { useState } from 'react'
import type { Action } from '../model'
import { Example, useExample } from './Example'
import { Dropdown } from '../ui/Dropdown'
import { makeRequest, paramValue, preferredType, serverBase } from './generate'
import { operationsFor, entries, resolve, text, type Node, type Operation } from './openapi'
import { CopyButton, Description, MoreDocs } from './Documentation'
import { Constraints, typeName } from './SchemaTree'
import { Security } from './Security'
import { Responses } from './Responses'
import { useServers } from './Servers'

function Parameters({ doc, params }: { doc: Node; params: Node[] }) {
  if (!params.length) return <p className="specInset">No parameters</p>
  return (
    <div className="specInset">
      <div className="specParam specColumnNames">
        <strong>Name</strong>
        <strong>Description</strong>
      </div>
      {params.map((p) => {
        const schema = resolve(doc, p.schema ?? p)
        const sample = paramValue(doc, p)
        return (
          <div className="specParam" key={p.in + ' ' + p.name}>
            <div>
              <strong>{text(p.name)}</strong>{' '}
              {(p.required || p.in === 'path') && <small> * required</small>}
              <div>
                <code>{typeName(schema)}</code>
              </div>
              <em>({text(p.in)})</em>
              {p.deprecated && <small> Deprecated</small>}
            </div>
            <div>
              <Description value={p.description || schema.description} />
              <Constraints schema={schema} />
              {schema.items && (
                <div>
                  Items <code>{typeName(resolve(doc, schema.items))}</code>
                  <Constraints schema={resolve(doc, schema.items)} />
                </div>
              )}
              {sample && schema.example === undefined && schema.default === undefined && (
                <div>
                  Example <code>{sample}</code>
                </div>
              )}
              {entries(p.examples).map(([name, v]) => (
                <div key={name}>
                  {name} <code>{JSON.stringify(resolve(doc, v).value)}</code>
                </div>
              ))}
              {text(p.style) && (
                <div>
                  Style <code>{text(p.style)}</code>
                  {p.explode != null && ' · explode ' + String(p.explode)}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

type Props = { doc: Node; op: Operation; server: string; action: Action; hasCollections: boolean }
export function OperationDetails({ doc, op, server, action, hasCollections }: Props) {
  const [type, setType] = useState(preferredType(op.content))
  const preview = useExample(doc, op.content, type, 'Request example')
  const override = useServers(op.servers, op.serverDefinitions, 'Operation server')
  const base = override.url ?? server
  const url = serverBase(base) + op.path
  function create(save: boolean) {
    const req = makeRequest(doc, { ...op, servers: [], content: { [type]: preview.media } }, base, type)
    if (save && !hasCollections)
      action('collection', { id: crypto.randomUUID(), name: text(doc.info.title), item: [req] })
    else action(save ? 'request' : 'scratch', req)
  }
  return (
    <div className="specDetails">
      <div className="specInset specOpIntro">
        <Description value={op.description} />
        <MoreDocs docs={op.externalDocs} />
        {op.servers.length > 0 && override.control}
        <div className="specLine">
          <code>{url}</code>
          <CopyButton value={url} label="Copy endpoint URL" />
          <div className="spacer" />
          {op.operationId && (
            <span>
              Operation ID <code>{op.operationId}</code>
            </span>
          )}
        </div>
      </div>
      <div className="specBand">
        <h3>Parameters</h3>
        <div className="spacer" />
        <button className="soft" onClick={() => create(true)}>
          <BookmarkPlus size={15} />
          Save to collection
        </button>
        <button className="solid" onClick={() => create(false)}>
          <SquareArrowOutUpRight size={15} />
          Open request
        </button>
      </div>
      <Details doc={doc} op={op} type={type} setType={setType} preview={preview} />
      {entries(op.callbacks).map(([name, callback]) => (
        <Events
          key={name}
          title={'Callback · ' + name}
          doc={doc}
          events={operationsFor(doc, resolve(doc, callback))}
        />
      ))}
    </div>
  )
}

function Details({
  doc,
  op,
  type,
  setType,
  preview,
}: {
  doc: Node
  op: Operation
  type: string
  setType: (type: string) => void
  preview: ReturnType<typeof useExample>
}) {
  return (
    <>
      <Parameters doc={doc} params={op.parameters} />
      {type && (
        <>
          <div className="specBand">
            <h3>Request body {op.required && <small>required</small>}</h3>
            <div className="spacer" />
            <Dropdown
              label="Request content type"
              options={Object.keys(op.content)}
              value={type}
              change={setType}
            />
          </div>
          <div className="specInset">
            <Description value={op.bodyDescription} />
            <Example key={type} doc={doc} {...preview} />
          </div>
        </>
      )}
      <Responses doc={doc} responses={op.responses} />
    </>
  )
}

function EventBody({ doc, op }: { doc: Node; op: Operation }) {
  const [type, setType] = useState(preferredType(op.content))
  const preview = useExample(doc, op.content, type, 'Request example')
  return (
    <div className="specDetails">
      <div className="specInset">
        <Description value={op.description || op.summary} />
        {!!op.security.length && <Security doc={doc} requirements={op.security} />}
      </div>
      <div className="specBand">
        <h3>Parameters</h3>
      </div>
      <Details doc={doc} op={op} type={type} setType={setType} preview={preview} />
    </div>
  )
}

export function Events({ doc, events, title }: { doc: Node; events: Operation[]; title: string }) {
  const [opened, setOpened] = useState('')
  if (!events.length) return null
  return (
    <div className="specEvents">
      <h3>{title}</h3>
      {events.map((op) => (
        <div key={op.id} className="specRow" data-verb={op.method}>
          <button
            className="specOperation"
            aria-expanded={opened === op.id}
            onClick={() => setOpened(opened === op.id ? '' : op.id)}
          >
            <b>{op.method}</b>
            <code>{op.path}</code>
            <span>{op.operationId}</span>
            <ChevronDown size={17} />
          </button>
          {opened === op.id && <EventBody doc={doc} op={op} />}
        </div>
      ))}
    </div>
  )
}
