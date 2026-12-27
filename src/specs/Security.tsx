import { LockKeyhole } from 'lucide-react'
import { Description } from './Documentation'
import { array, entries, object, resolve, text, type Node } from './openapi'

export function schemes(doc: Node) {
  return object(doc.components?.securitySchemes ?? doc.securityDefinitions)
}

function Scheme({ doc, name, scopes }: { doc: Node; name: string; scopes?: unknown }) {
  const scheme = resolve(doc, schemes(doc)[name])
  const flows = scheme.flow ? [[text(scheme.flow), scheme] as const] : entries(scheme.flows)
  const required = array(scopes).map(text)
  return (
    <div className="specScheme">
      <div className="specLine">
        <LockKeyhole size={14} />
        <strong>{name}</strong>
        <code>
          {[text(scheme.type) || 'Unknown scheme', text(scheme.scheme), text(scheme.bearerFormat)]
            .filter(Boolean)
            .join(' · ')}
        </code>
        {text(scheme.name) && (
          <span>
            {text(scheme.in)} <code>{text(scheme.name)}</code>
          </span>
        )}
      </div>
      <Description value={scheme.description} />
      {text(scheme.openIdConnectUrl) && <code>{text(scheme.openIdConnectUrl)}</code>}
      {!!required.length && (
        <div>
          Required scopes <code>{required.join(', ')}</code>
        </div>
      )}
      {flows.map(([flow, data]) => (
        <div key={flow}>
          <strong>{flow} flow</strong>
          {['authorizationUrl', 'tokenUrl', 'refreshUrl'].map(
            (key) =>
              text(data?.[key]) && (
                <div key={key}>
                  {key} <code>{text(data[key])}</code>
                </div>
              ),
          )}
          {entries(data?.scopes).map(([scope, desc]) => (
            <div key={scope}>
              <code>{scope}</code> {text(desc)}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

export function Security({ doc, requirements }: { doc: Node; requirements?: Node[] }) {
  const options = requirements ?? [schemes(doc)]
  return (
    <div className="specSecurity">
      {options.map((option, i) => (
        <div key={i}>
          {i > 0 && <strong>OR</strong>}
          {!Object.keys(option).length && <p>Anonymous access allowed</p>}
          {entries(option).map(([name, scopes]) => (
            <Scheme key={name} doc={doc} name={name} scopes={scopes} />
          ))}
        </div>
      ))}
    </div>
  )
}
