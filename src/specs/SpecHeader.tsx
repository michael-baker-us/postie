import { Download, FolderPlus, LockKeyhole, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { download } from '../api'
import { Description, DocLink, MoreDocs } from './Documentation'
import { schemes, Security } from './Security'
import { text, type Node, type Operation, type inspect } from './openapi'
import { serverBase } from './generate'
import type { SpecsState } from './useSpecs'

type Props = {
  doc: Node
  source: string
  file: string
  specs: SpecsState
  api: ReturnType<typeof inspect>
  server: string
  controls: React.ReactNode
  save: (items: Operation[]) => void
}
export function SpecHeader({ doc, source, file, specs, api, server, controls, save }: Props) {
  const { operations, unresolved } = api
  const { contact, license, termsOfService } = doc.info
  const [auth, setAuth] = useState(false)
  const [remove, confirm] = useState(false)
  return (
    <div className="specIntro">
      <div className="specLine">
        <h2>{text(doc.info.title)}</h2>
        {!!doc.info.version && <code>{String(doc.info.version)}</code>}
        <span className="specBadge">
          {doc.swagger ? 'Swagger ' + doc.swagger : 'OpenAPI ' + doc.openapi}
        </span>
        <div className="spacer" />
        <button data-tip="" aria-label="Download original spec" onClick={() => download(file, source)}>
          <Download size={16} />
        </button>
        <button data-tip="" aria-label="Remove spec" onClick={() => confirm(!remove)}>
          <Trash2 size={16} />
        </button>
        <button className="solid" disabled={!operations.length} onClick={() => save(operations)}>
          <FolderPlus size={16} />
          Save as collection
        </button>
      </div>
      {remove && (
        <div className="specLine specWarning">
          Remove {file} from this workspace? Saved requests will stay.
          <button className="soft" onClick={() => confirm(false)}>
            Cancel
          </button>
          <button className="DELETE" onClick={() => specs.remove(file, source)}>
            Remove file
          </button>
        </div>
      )}
      {text(doc.info.summary) && <strong>{text(doc.info.summary)}</strong>}
      <Description value={doc.info.description} />
      <div className="specLine specLinks">
        {text(termsOfService) && <DocLink url={termsOfService}>Terms of service</DocLink>}
        {contact && (
          <DocLink url={text(contact.url) || (text(contact.email) && 'mailto:' + text(contact.email))}>
            {text(contact.name) || text(contact.email) || 'Contact developer'}
          </DocLink>
        )}
        {text(license?.name) && <DocLink url={license.url}>{text(license.name)}</DocLink>}
        <MoreDocs docs={doc.externalDocs} />
      </div>
      <div className="specLine specServer">
        <strong>Servers</strong>
        {controls}
        {serverBase(server).startsWith('{{baseUrl}}') && (
          <span>
            Set <code>{'{{baseUrl}}'}</code> in your environment.
          </span>
        )}
        <div className="spacer" />
        {Object.keys(schemes(doc)).length > 0 && (
          <button className="specAuth" aria-expanded={auth} onClick={() => setAuth(!auth)}>
            <LockKeyhole size={15} />
            Authorization
          </button>
        )}
      </div>
      {auth && <Security doc={doc} />}
      {!!unresolved.length && (
        <details className="specWarning">
          <summary>
            {unresolved.length} unresolved references · Some requests may be incomplete. External files
            are never fetched.
          </summary>
          {unresolved.map((ref) => (
            <div key={ref}>{ref}</div>
          ))}
        </details>
      )}
    </div>
  )
}
