import { ArrowDownToLine } from 'lucide-react'
import { api, download } from '../api'
import type { Entry, Workspace } from '../model'

type Props = {
  ws: Workspace
  target: Entry
  close: () => void
  message: (text: string) => void
}

export function Exporter({ ws, target, close, message }: Props) {
  return (
    <div className="form">
      <strong>{target.name}</strong>
      <p>
        {target.values
          ? 'The environment file includes all saved values, including secrets in plaintext. Keep it out of Git.'
          : 'Download a Newman-compatible v2.1 collection with its folders, requests and scripts. Export environments separately.'}
      </p>
      <p>Only saved changes are included.</p>
      <button
        className="solid"
        onClick={async () => {
          try {
            const { filename, data } = await api('export', {
              workspaceId: ws.workspaceId,
              id: target.id,
              environment: !!target.values,
              revision: ws.revision,
            })
            download(filename, JSON.stringify(data, null, 2) + '\n')
            close()
          } catch (error) {
            message((error as Error).message)
          }
        }}
      >
        <ArrowDownToLine />
        Download JSON
      </button>
    </div>
  )
}
