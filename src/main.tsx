import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { api, isDemo } from './api'
import { App } from './app/App'
import type { Destination } from './search/query'
import type { Session } from './app/session'
import type { Workspace } from './model'
import { read } from './preferences'
import './style.css'

function WorkspaceHost({ initial }: { initial: Workspace }) {
  const sessions = useRef(new Map<string, Session>())
  const [current, setCurrent] = useState<{
    workspace: Workspace
    session?: Session
    destination?: Destination
  }>({
    workspace: initial,
  })
  const id = current.workspace.workspaceId
  useEffect(() => {
    if (isDemo) return
    localStorage.setItem('postie.workspace', JSON.stringify(id))
    sessionStorage.setItem('postie.workspace', id)
  }, [id])

  function switchTo(workspace: Workspace, previous: Session, destination?: Destination) {
    sessions.current.set(previous.ws.workspaceId, previous)
    let session = sessions.current.get(workspace.workspaceId)
    sessions.current.delete(workspace.workspaceId)
    if (session && session.ws.revision !== workspace.revision) {
      // Keep the original revision with dirty drafts so a save cannot overwrite external edits.
      if (Object.keys(session.drafts).length)
        workspace = { ...session.ws, workspaceName: workspace.workspaceName }
      else session = undefined
    }
    setCurrent({ workspace, session, destination })
  }
  return (
    <App
      key={id}
      initial={current.workspace}
      session={current.session}
      sessions={sessions.current}
      destination={current.destination}
      switchTo={switchTo}
      inactiveDrafts={[...sessions.current.values()].some(
        (session) => Object.keys(session.drafts).length > 0,
      )}
    />
  )
}

const root = createRoot(document.getElementById('root')!)
async function openWorkspace(workspaceId: string) {
  try {
    const ws = await api('load', { workspaceId, restore: true })
    root.render(<WorkspaceHost initial={ws} />)
  } catch (e) {
    root.render(
      <div className="form">
        <p role="alert">Unable to open workspace. {String(e)}</p>
        {workspaceId !== 'default' && (
          <button className="soft" onClick={() => openWorkspace('default')}>
            Open default workspace
          </button>
        )}
      </div>,
    )
  }
}
void openWorkspace(
  isDemo ? 'default' : sessionStorage.getItem('postie.workspace') || read('workspace', 'default'),
)
