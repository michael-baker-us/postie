import { useState } from 'react'
import type { Info } from '../model'
import { Dropdown, folderOption } from '../ui/Dropdown'
import type { WorkspaceActions } from './useWorkspaceActions'

export function EntryForm({ actions, folders }: { actions: WorkspaceActions; folders: Info[] }) {
  const { dialog, close, target, initialParent, action, submit } = actions
  const [name, setName] = useState(() => {
    if (dialog === 'collection' && target?.item) return target.name
    if (dialog === 'rename') return target!.name
    if (dialog === 'request') return target?.request ? target.name : 'New Request'
    return ''
  })
  const [missingName, setMissingName] = useState(false)
  const [parent, setParent] = useState(initialParent)
  return (
    <form
      noValidate
      autoComplete="off"
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!['close', 'delete', 'move'].includes(dialog) && !name.trim()) {
          setMissingName(true)
          e.currentTarget.querySelector('input')?.focus()
          return
        }
        submit(name.trim(), parent)
      }}
    >
      {dialog === 'move' ? (
        <label>
          Move {target?.name} to
          <Dropdown
            label={'Move ' + target?.name + ' to'}
            value={parent}
            change={setParent}
            options={[
              ...(target?.item ? [['', 'Top level'] as [string, string]] : []),
              ...folders
                .filter((i) => ![...i.parents, i.node].some((n) => n.id === target?.id))
                .map(folderOption),
            ]}
          />
          {target?.item && (
            <small>
              {parent
                ? 'This will be a folder in the destination collection.'
                : 'This will be a standalone collection.'}
            </small>
          )}
        </label>
      ) : dialog === 'delete' || dialog === 'close' ? (
        <p>
          {dialog === 'close' ? 'Discard changes to ' : 'Delete '}
          {target?.name}
          {target?.item ? ' and all its contents' : ''}?
        </p>
      ) : (
        <>
          <label>
            Name
            <input
              autoFocus
              aria-label="Name"
              required
              aria-invalid={missingName}
              aria-describedby={missingName ? 'name-error' : undefined}
              value={name}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setName(e.target.value)
                setMissingName(false)
              }}
            />
            {missingName && (
              <small className="fieldError" id="name-error" role="alert">
                Enter a name.
              </small>
            )}
          </label>
          {dialog === 'collection' && target?.item && (
            <p>This creates an independent copy. Changes to the spec won't overwrite your requests.</p>
          )}
          {['folder', 'request'].includes(dialog) && (
            <label>
              Save to
              <Dropdown
                label="Save to"
                value={parent}
                change={setParent}
                options={folders.map(folderOption)}
              />
            </label>
          )}
        </>
      )}
      <div className="buttons">
        <button type="button" onClick={close}>
          Cancel
        </button>
        {dialog === 'request' && !parent ? (
          <button type="button" className="solid" onClick={() => action('collection')}>
            New collection
          </button>
        ) : (
          <button className="solid" type="submit">
            {dialog === 'delete' ? 'Delete' : dialog === 'close' ? 'Discard' : 'Save'}
          </button>
        )}
      </div>
    </form>
  )
}
