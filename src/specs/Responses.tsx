import { useState } from 'react'
import { Dropdown } from '../ui/Dropdown'
import { Description } from './Documentation'
import { Example, useExample } from './Example'
import { preferredType } from './generate'
import { entries, object, resolve, text, type Node } from './openapi'
import { Constraints, typeName } from './SchemaTree'

function ResponseRow({ doc, code, response }: { doc: Node; code: string; response: Node }) {
  const content = object(response.content)
  const [type, setType] = useState(preferredType(content))
  const preview = useExample(doc, content, type, 'Response example')
  const headers = entries(response.headers)
  const links = entries(response.links)
  return (
    <div className="specResponse">
      <code className="specStatus" data-class={code[0]}>
        {code}
      </code>
      <div>
        <Description value={response.description} />
        {type && (
          <>
            <div className="specLine">
              Media type{' '}
              <Dropdown
                label="Response content type"
                options={Object.keys(content)}
                value={type}
                change={setType}
              />
            </div>
            <Example key={type} doc={doc} {...preview} response />
          </>
        )}
        {!!headers.length && (
          <div className="specHeaders">
            <strong>Headers</strong>
            {headers.map(([name, value]) => {
              const header = resolve(doc, value)
              const s = resolve(doc, header.schema ?? header)
              return (
                <div key={name}>
                  <code>{name}</code> · {typeName(s)}
                  <Description value={header.description} />
                  <Constraints schema={s} />
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div className="specLinksColumn">
        {!links.length && <em>No links</em>}
        {links.map(([name, value]) => {
          const link = resolve(doc, value)
          return (
            <details key={name}>
              <summary>{name}</summary>
              <code>{text(link.operationId || link.operationRef)}</code>
              <Description value={link.description} />
              {entries(link.parameters).map(([key, val]) => (
                <div key={key}>
                  {key} <code>{JSON.stringify(val)}</code>
                </div>
              ))}
            </details>
          )
        })}
      </div>
    </div>
  )
}

export function Responses({ doc, responses }: { doc: Node; responses: Node }) {
  return (
    <>
      <div className="specBand">
        <h3>Responses</h3>
      </div>
      {Object.keys(responses).length ? (
        <div className="specInset">
          <div className="specResponse specColumnNames">
            <strong>Code</strong>
            <strong>Description</strong>
            <strong>Links</strong>
          </div>
          {entries(responses).map(([code, response]) => (
            <ResponseRow key={code} doc={doc} code={code} response={response} />
          ))}
        </div>
      ) : (
        <p className="specInset">No responses documented.</p>
      )}
    </>
  )
}
