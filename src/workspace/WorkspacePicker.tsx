import { Check, Folder, FolderOpen, Pencil, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import type { Workspace } from '../model'

type Space = { id: string; name: string; root: string }

export function WorkspacePicker({
  workspace,
  name,
  busy,
  switchTo,
  rename,
  close,
}: {
  workspace: Workspace
  name: string
  busy: boolean
  switchTo: (next: Workspace) => void
  rename: (name: string) => void
  close: () => void
}) {
  const [spaces, setSpaces] = useState<(Space | { root: string; error: string })[]>([
    { id: workspace.workspaceId, name, root: workspace.root },
  ])
  const [mode, setMode] = useState<'create' | 'rename'>()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const id = workspace.workspaceId
  useEffect(() => {
    let active = true
    api('workspaces')
      .then((list) => {
        if (active) setSpaces(list)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [])
  function edit(action?: 'create' | 'rename') {
    setValue(action === 'rename' ? name : '')
    setMode(action)
    setError('')
  }
  async function submit(workspaceId?: string) {
    if (busy || pending) return
    if (workspaceId === id) return close()
    setPending(true)
    setError('')
    try {
      if (mode === 'rename') {
        const updated: Space = await api('rename-workspace', { workspaceId: id, name: value })
        rename(updated.name)
        setSpaces((list) => list.map((space) => (space.root === updated.root ? updated : space)))
        edit()
      } else {
        const next: Workspace = workspaceId
          ? await api('load', { workspaceId })
          : await api('create-workspace', { name: value })
        if (panel.current) switchTo(next)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="spacePicker" ref={panel}>
      {mode ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <strong>{mode === 'create' ? 'New workspace' : 'Rename workspace'}</strong>
          <label>
            Workspace name
            <input
              autoFocus
              maxLength={80}
              value={value}
              placeholder="Workspace name"
              onChange={(event) => {
                setValue(event.target.value)
                setError('')
              }}
            />
          </label>
          <p>
            {mode === 'create'
              ? 'Start with empty collections and environments in a separate local folder.'
              : 'The local folder and its files will stay in place.'}
          </p>
          <div className="buttons">
            <button type="button" disabled={pending} onClick={() => edit()}>
              Cancel
            </button>
            <button type="submit" className="solid" disabled={pending || busy || !value.trim()}>
              {mode === 'create' ? 'Create workspace' : 'Save name'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="choices">
            {spaces.map((space) => {
              if ('error' in space)
                return (
                  <p className="error" key={space.root}>
                    {space.error} in {space.root}/_workspace.json
                  </p>
                )
              const current = space.id === id
              return (
                <div className="spaceRow" key={space.id}>
                  <button
                    aria-current={current}
                    disabled={pending || busy}
                    onClick={() => submit(space.id)}
                  >
                    {current ? <FolderOpen /> : <Folder />}
                    <span data-tip={space.name}>{space.name}</span>
                    {current && <Check className="blue" />}
                  </button>
                  {current && (
                    <button
                      data-tip=""
                      aria-label="Rename workspace"
                      disabled={busy || pending}
                      onClick={() => edit('rename')}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <button className="blue addSpace" onClick={() => edit('create')} disabled={busy || pending}>
            <Plus />
            New workspace
          </button>
          <div className="form spaceFiles">
            <div>
              <strong>Local files</strong>
              <div className="spacer" />
              <button
                aria-label="Reload from disk"
                disabled={busy || pending}
                onClick={() => location.reload()}
              >
                <RefreshCw size={14} /> Reload from disk
              </button>
            </div>
            <code>{workspace.root}</code>
            <p>
              Environments are stored locally in plaintext and excluded from Git by default. No cloud
              sync.
            </p>
          </div>
        </>
      )}
      {busy && <p>Wait for the current operation to finish before switching workspaces.</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}
