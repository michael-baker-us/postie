import { Download, FolderPlus, LockKeyhole, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { download } from '../api'
import { Dropdown } from '../ui/Dropdown'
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
  setServer: (url: string) => void
  save: (items: Operation[]) => void
}
export function SpecHeader({ doc, source, file, specs, api, server, setServer, save }: Props) {
  const { operations, servers, unresolved } = api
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
      {text(doc.info.description) && <p>{text(doc.info.description)}</p>}
      <div className="specLine specServer">
        <span>Server</span>
        <Dropdown
          label="Spec server"
          value={server}
          options={servers.map((url) => [url, serverBase(url)] as [string, string])}
          change={setServer}
        />
        {serverBase(server).startsWith('{{baseUrl}}') && (
          <span>
            Set <code>{'{{baseUrl}}'}</code> in your environment.
          </span>
        )}
        <div className="spacer" />
        <LockKeyhole size={13} />
        Read-only
      </div>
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
