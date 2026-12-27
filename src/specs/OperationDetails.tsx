import { BookmarkPlus, SquareArrowOutUpRight } from 'lucide-react'
import { useState } from 'react'
import type { Action } from '../model'
import { Example, useExample } from './Example'
import { Dropdown } from '../ui/Dropdown'
import { makeRequest, paramValue, preferredType, serverBase } from './generate'
import { array, entries, object, resolve, text, type Node, type Operation } from './openapi'

function ResponseDetails({ doc, response }: { doc: Node; response: Node }) {
  const content = object(response.content)
  const [type, setType] = useState(preferredType(content))
  const preview = useExample(doc, content, type, 'Response example')
  return (
    <>
      <div className="specLine">
        <span>{text(response.description)}</span>
        {type && (
          <Dropdown
            label="Response content type"
            options={Object.keys(content)}
            value={type}
            change={setType}
          />
        )}
      </div>
      {entries(response.headers).map(([name, value]) => (
        <p key={name}>
          <code>{name}</code> {text(resolve(doc, value).description)}
        </p>
      ))}
      {type && <Example key={type} doc={doc} {...preview} response />}
    </>
  )
}

type Props = { doc: Node; op: Operation; server: string; action: Action; hasCollections: boolean }
export function OperationDetails({ doc, op, server, action, hasCollections }: Props) {
  const [type, setType] = useState(preferredType(op.content))
  const preview = useExample(doc, op.content, type, 'Request example')
  const codes = Object.keys(op.responses)
  const [code, setCode] = useState(codes[0])
  const schemes = object(doc.components?.securitySchemes ?? doc.securityDefinitions)
  const auth = op.security
    .map(
      (option) =>
        entries(option)
          .map(([name, scopes]) => {
            const scheme = resolve(doc, schemes[name])
            return [name, text(scheme.scheme ?? scheme.type), ...array(scopes).map(text)]
              .filter(Boolean)
              .join(' · ')
          })
          .join(' + ') || 'Optional',
    )
    .join(' or ')
  function create(save: boolean) {
    const req = makeRequest(doc, { ...op, content: { [type]: preview.media } }, server, type)
    if (save && !hasCollections)
      action('collection', { id: crypto.randomUUID(), name: text(doc.info.title), item: [req] })
    else action(save ? 'request' : 'scratch', req)
  }
  return (
    <div className="specDetails">
      <div className="specLine">
        <code className="specUrl">{serverBase(op.servers[0] ?? server) + op.path}</code>
        <button className="soft" onClick={() => create(true)}>
          <BookmarkPlus size={15} />
          Save to collection
        </button>
        <button className="solid" onClick={() => create(false)}>
          <SquareArrowOutUpRight size={15} />
          Open request
        </button>
      </div>
      {op.description && <p>{op.description}</p>}
      {(auth || op.operationId) && (
        <div className="specLine specMeta">
          {op.operationId && (
            <span>
              Operation ID <code>{op.operationId}</code>
            </span>
          )}
          {auth && (
            <span>
              Security <code>{auth}</code>
            </span>
          )}
        </div>
      )}
      {!!op.parameters.length && (
        <>
          <h3>Parameters</h3>
          <div className="specParams">
            {op.parameters.map((p) => {
              const s = resolve(doc, p.schema ?? p)
              const value = paramValue(doc, p)
              return (
                <div key={p.in + ' ' + p.name}>
                  <span>
                    <code>{p.name}</code> {(p.required || p.in === 'path') && <small>Required</small>}
                  </span>
                  <span>
                    {p.in} · {text(s.type) || 'any'} {text(s.format)}
                  </span>
                  <span>
                    {text(p.description)} {value && <code>{value}</code>}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}
      {(type || code) && (
        <div className="specPayloads">
          {type && (
            <div>
              <div className="specLine">
                <h3>Request body {op.required && <small>Required</small>}</h3>
                <Dropdown
                  label="Request content type"
                  options={Object.keys(op.content)}
                  value={type}
                  change={setType}
                />
              </div>
              {op.bodyDescription && <p>{op.bodyDescription}</p>}
              <Example key={type} doc={doc} {...preview} />
            </div>
          )}
          {code && (
            <div>
              <div className="specLine">
                <h3>Responses</h3>
                <div className="specCodes">
                  {codes.map((c) => (
                    <button key={c} aria-pressed={code === c} onClick={() => setCode(c)}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <ResponseDetails key={code} doc={doc} response={op.responses[code]} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
