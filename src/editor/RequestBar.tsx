import {
  Box,
  ChevronDown,
  ChevronRight,
  CodeXml,
  Download,
  Folder,
  Globe,
  Layers,
  Play,
  PanelsTopLeft,
  Save,
} from 'lucide-react'
import { useState } from 'react'
import { methods, parseUrl, type Entry, type Row } from '../model'
import { mod } from '../ui/ControlTooltip'
import { Dropdown } from '../ui/Dropdown'
import type { Trigger } from '../ui/Popover'
import { isCurl } from './curl'
import { SplitControls } from './SplitControls'
import type { AppSettings } from '../app/useSettings'
import type { EditProps, UpdateRequest } from './editorTypes'
import { VariableInput } from './VariableInput'

export type BarProps = EditProps & {
  savedParams?: Row[]
  parents: Entry[]
  save: (as: boolean) => void
  send: (download?: boolean) => void
  busy: boolean
  code: Trigger
  layoutMenu: Trigger
  runner: () => void
  open: (id: string) => void
  pasteCurl: (text: string) => void
}
export function RequestBar({
  entry,
  savedParams,
  change,
  parents,
  save,
  send,
  busy,
  code,
  layoutMenu,
  split,
  runner,
  open,
  pasteCurl,
  params,
  update,
}: BarProps & {
  params: Row[]
  update: UpdateRequest
  split: Pick<AppSettings, 'layout' | 'manual' | 'toggleLayout'>
}) {
  const req = entry.request
  const [renaming, setRenaming] = useState(false)
  const [menu, setMenu] = useState('')
  return (
    <div className="requestHead">
      <div className="crumbbar">
        {req ? (
          <Globe className="blue" />
        ) : entry.values ? (
          <Layers />
        ) : parents.length ? (
          <Folder />
        ) : (
          <Box />
        )}
        <div className="crumbs">
          {parents.map((n, index) => (
            <button key={n.id} aria-label={n.name} data-tip="" onClick={() => open(n.id)}>
              {index ? (
                <Folder className="parentIcon" size={14} />
              ) : (
                <Box className="parentIcon" size={14} />
              )}
              <span>{n.name}</span>
              <ChevronRight size={13} />
            </button>
          ))}
          {renaming ? (
            <input
              autoFocus
              aria-label="Rename tab"
              autoComplete="off"
              defaultValue={entry.name}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Escape') e.currentTarget.value = entry.name
                else if (e.key !== 'Enter') return
                e.preventDefault()
                e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const name = e.target.value.trim()
                setRenaming(false)
                if (name && name !== entry.name) change({ ...entry, name })
              }}
            />
          ) : (
            <strong data-tip="Double-click to rename" onDoubleClick={() => setRenaming(true)}>
              {entry.name}
            </strong>
          )}
        </div>
        <div className="split">
          <button data-tip="Save" aria-keyshortcuts={mod + '+S'} onClick={() => save(false)}>
            <Save />
            Save
          </button>
          {req && (
            <button data-tip="" aria-label="Save options" onClick={() => setMenu(menu ? '' : 'save')}>
              <ChevronDown size={14} />
            </button>
          )}
          {menu === 'save' && (
            <div className="menu">
              <button
                onClick={() => {
                  save(true)
                  setMenu('')
                }}
              >
                Save as…
              </button>
            </div>
          )}
        </div>
        {req ? (
          <>
            <div className="vr" />
            <SplitControls
              layout={split.layout}
              manual={split.manual}
              toggleLayout={split.toggleLayout}
              location="header"
            />
            <button className="paneLayoutMenu" data-tip="" aria-label="Pane layout" {...layoutMenu}>
              <PanelsTopLeft size={16} />
            </button>
            <button data-tip="" aria-label="Generate code" {...code}>
              <CodeXml size={19} />
            </button>
          </>
        ) : (
          entry.item && (
            <button className="solid" onClick={runner}>
              <Play /> Run
            </button>
          )
        )}
      </div>
      {req && (
        <div className="sendbar">
          <div className="address">
            <div className={'verb ' + req.method}>
              <Dropdown
                label="HTTP method"
                value={req.method}
                options={methods.includes(req.method) ? methods : [req.method, ...methods]}
                change={(method) => update({ method })}
              />
            </div>
            <div className="url">
              <VariableInput
                url
                aria-label="Request URL"
                placeholder="Enter URL or paste cURL"
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text/plain')
                  if (!isCurl(text)) return
                  e.preventDefault()
                  pasteCurl(text)
                }}
                value={req.url}
                spellCheck={false}
                autoFocus={!req.url}
                change={(url) =>
                  change({
                    ...entry,
                    request: { ...req, url },
                    params: parseUrl(url, params, savedParams),
                  })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) send()
                }}
              />
            </div>
          </div>
          <div className="send split">
            <button
              data-tip={busy ? 'Cancel request' : 'Send request'}
              aria-keyshortcuts={mod + '+Enter'}
              onClick={() => send()}
            >
              {busy ? 'Cancel' : 'Send'}
            </button>
            <button
              data-tip=""
              aria-label="Send options"
              aria-expanded={menu === 'send'}
              disabled={busy}
              onClick={() => setMenu(menu ? '' : 'send')}
            >
              <ChevronDown />
            </button>
            {menu === 'send' && (
              <div className="menu">
                <button
                  onClick={() => {
                    setMenu('')
                    send(true)
                  }}
                >
                  <Download size={16} /> Send and Download
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {menu && <div className="dismiss" onClick={() => setMenu('')} />}
    </div>
  )
}
