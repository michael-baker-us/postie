import { Eye, EyeOff, MoreHorizontal, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { description, type Row } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { Code } from './Code'
import { VariableInput } from './VariableInput'

export function Rows({
  rows = [],
  change,
  label,
  variables = false,
  generated,
}: {
  rows?: Row[]
  change: (rows: Row[]) => void
  label: string
  variables?: boolean
  generated?: ReactNode
}) {
  const clearDialog = useRef<HTMLDialogElement>(null)
  const [bulk, setBulk] = useState<string | null>(null)
  const [reveal, setReveal] = useState(false)
  const list = [...rows, { key: '', value: '' }]
  const edit = (i: number, patch: Partial<Row>) => {
    const next = rows.slice()
    next[i] = { ...list[i], ...patch }
    change(next)
  }
  function toggleBulk() {
    if (bulk === null)
      setBulk(rows.map((r) => (r.disabled ? '//' : '') + r.key + ':' + r.value).join('\n'))
    else {
      change(
        bulk
          .split('\n')
          .filter(Boolean)
          .map((line, i) => {
            const [key, ...rest] = line.replace(/^\/\//, '').split(':')
            return { ...rows[i], key, value: rest.join(':'), disabled: line.startsWith('//') }
          }),
      )
      setBulk(null)
    }
  }
  return (
    <div className="rows">
      <dialog
        className="clearRows"
        ref={clearDialog}
        aria-label={'Clear ' + label.toLowerCase()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <strong>Clear {label.toLowerCase()}?</strong>
        <p>
          This will remove {rows.length === 1 ? '1 row' : 'all ' + rows.length + ' rows'} from this tab.
        </p>
        <div className="buttons">
          <button type="button" onClick={() => clearDialog.current?.close()}>
            Cancel
          </button>
          <button
            type="button"
            className="removeRows"
            onClick={() => {
              clearDialog.current?.close()
              change([])
            }}
          >
            Clear all
          </button>
        </div>
      </dialog>
      <div className="rowtitle">
        <b>{label}</b>
        <span className="spacer" />
        {variables && (
          <button onClick={() => setReveal(!reveal)}>
            {reveal ? <EyeOff /> : <Eye />} {reveal ? 'Hide' : 'Show'} secrets
          </button>
        )}
        <button onClick={toggleBulk}>{bulk === null ? 'Bulk Edit' : 'Apply changes'}</button>
      </div>
      {bulk !== null ? (
        <div className="bulk">
          <Code variables autoFocus localHistory value={bulk} change={setBulk} />
        </div>
      ) : (
        <div className="gridtable">
          <div className="gridrow headings">
            <span />
            <span>{variables ? 'Variable' : 'Key'}</span>
            <span>Value</span>
            <span>{variables ? 'Type' : 'Description'}</span>
            <span>
              <button
                data-tip=""
                aria-label="Clear all rows"
                disabled={!rows.length}
                onClick={() => clearDialog.current?.showModal()}
              >
                <MoreHorizontal />
              </button>
            </span>
          </div>
          {generated}
          {list.map((r, i) => (
            <div key={i} className={'gridrow ' + (r.disabled ? 'disabled' : '')}>
              <span>
                {i < rows.length && (
                  <input
                    type="checkbox"
                    aria-label={'Enable ' + r.key}
                    checked={!r.disabled}
                    onChange={() => edit(i, { disabled: !r.disabled })}
                  />
                )}
              </span>
              {variables ? (
                <input
                  placeholder={i === rows.length ? 'Key' : ''}
                  aria-label={'Key ' + (i + 1)}
                  value={r.key ?? ''}
                  onChange={(e) => edit(i, { key: e.target.value })}
                />
              ) : (
                <VariableInput
                  cell
                  placeholder={i === rows.length ? 'Key' : ''}
                  aria-label={'Key ' + (i + 1)}
                  value={r.key ?? ''}
                  change={(key) => edit(i, { key })}
                />
              )}
              <VariableInput
                cell
                placeholder={i === rows.length ? 'Value' : ''}
                type={(r.type === 'secret' || r.secret) && !reveal ? 'password' : 'text'}
                aria-label={'Value ' + (i + 1)}
                value={r.value ?? ''}
                change={(value) => edit(i, { value })}
              />
              {variables ? (
                <span>
                  {i < rows.length && (
                    <Dropdown
                      label="Variable type"
                      value={r.type === 'secret' ? 'secret' : 'default'}
                      options={['default', 'secret']}
                      change={(type) => edit(i, { type })}
                    />
                  )}
                </span>
              ) : (
                <input
                  placeholder={i === rows.length ? 'Description' : ''}
                  aria-label={'Description ' + (i + 1)}
                  value={description(r)}
                  onChange={(e) => edit(i, { description: e.target.value })}
                />
              )}
              <span>
                {i < rows.length && (
                  <button
                    data-tip=""
                    aria-label="Remove row"
                    className="hoverOnly"
                    onClick={() => change(rows.filter((_, n) => n !== i))}
                  >
                    <Trash2 />
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
