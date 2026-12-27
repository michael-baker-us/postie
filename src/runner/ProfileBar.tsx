import { ChartNoAxesCombined, Copy, Save, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Dropdown } from '../ui/Dropdown'
import type { Profile } from './profiles'

type Props = {
  profiles: Profile[]
  current?: Profile
  choose: (profile?: Profile) => void
  save: (name: string, copy: boolean) => Promise<void>
  remove: () => Promise<void>
  saveButton?: React.RefObject<HTMLButtonElement | null>
  saving: boolean
  valid: boolean
  dirty: boolean
  record: boolean
  toggle: () => void
  history: () => void
}

export function ProfileBar({
  profiles,
  current,
  choose,
  save,
  remove,
  saveButton,
  saving: busy,
  valid,
  dirty,
  record,
  toggle,
  history,
}: Props) {
  const [mode, setMode] = useState<'save' | 'copy' | 'delete'>()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  function cancel() {
    setMode(undefined)
    setError('')
  }

  if (mode)
    return (
      <form
        className="profileBar"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          if (!busy) cancel()
        }}
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            if (mode === 'delete') await remove()
            else await save(name.trim(), mode === 'copy')
            setMode(undefined)
          } catch (e) {
            setError(String(e))
          }
        }}
      >
        {mode === 'delete' ? (
          <strong>Delete “{current!.name}” and its local history?</strong>
        ) : (
          <label>
            Configuration name
            <input
              autoFocus
              maxLength={80}
              placeholder="e.g. Checkout latency"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        <span className="spacer" />
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        <button
          ref={mode === 'delete' ? undefined : saveButton}
          className={mode === 'delete' ? 'DELETE soft' : 'solid'}
          disabled={busy || (mode !== 'delete' && (!name.trim() || !valid))}
        >
          {mode === 'delete' ? 'Delete' : 'Save'}
        </button>
        {error && (
          <small role="alert" className="fieldError">
            {error}
          </small>
        )}
      </form>
    )
  return (
    <div className="profileBar">
      <Dropdown
        label="Saved configurations"
        options={
          profiles.length
            ? [['', 'New configuration'], ...profiles.map((p): [string, string] => [p.id, p.name])]
            : []
        }
        value={current?.id ?? ''}
        change={(id) => choose(profiles.find((p) => p.id === id))}
      >
        <span>{current ? current.name + (dirty ? ' •' : '') : 'New configuration'}</span>
      </Dropdown>
      <button
        ref={saveButton}
        className="soft"
        disabled={!valid}
        onClick={() => {
          setName(current?.name ?? '')
          setMode('save')
        }}
      >
        <Save size={15} />
        {current ? 'Save changes' : 'Save configuration'}
      </button>
      {current && (
        <>
          <button
            aria-label="Save as new configuration"
            data-tip=""
            disabled={!valid}
            onClick={() => {
              setName('')
              setMode('copy')
            }}
          >
            <Copy size={15} />
          </button>
          <button aria-label="Delete configuration" data-tip="" onClick={() => setMode('delete')}>
            <Trash2 size={15} />
          </button>
        </>
      )}
      <span className="spacer" />
      <label
        className="check"
        data-tip={
          current
            ? 'Save local metrics, item names and collection fingerprints for comparisons'
            : 'Save a configuration to record metrics and collection changes'
        }
      >
        <input type="checkbox" checked={record} disabled={!current} onChange={toggle} /> Record history
      </label>
      <button className="soft" disabled={!current} onClick={history}>
        <ChartNoAxesCombined size={16} /> Run history
      </button>
    </div>
  )
}
