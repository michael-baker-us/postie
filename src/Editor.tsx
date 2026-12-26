import { useState, useRef, type CSSProperties, type ReactNode } from 'react'
import {
  ChevronDown,
  Trash2,
  MoreHorizontal,
  Eye,
  EyeOff,
  Plus,
  CodeXml,
  AlignLeft,
  Play,
  Globe,
  Save,
  ChevronRight,
  Folder,
  Layers,
  Box,
  Settings2,
} from 'lucide-react'
import { methods, description, parseUrl, urlWithParams, type Row, type Entry, type Auth } from './model'
import { VariableInput } from './Variables'
import { formats, contentType, isContentType } from './contentType'
import { Code } from './Code'

export function Dropdown({
  value,
  options,
  change,
  children,
  label,
}: {
  value: string
  options: string[]
  change: (s: string) => void
  children?: ReactNode
  label: string
}) {
  return (
    <label className="select">
      {children || value}
      <ChevronDown size={14} />
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}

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
          <Code variables autoFocus value={bulk} change={setBulk} />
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
                title="Clear all rows"
                disabled={!rows.length}
                onClick={() => {
                  if (confirm('Clear ' + label.toLowerCase() + '?')) change([])
                }}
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
                    title="Remove row"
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

function Authorization({ auth, change }: { auth?: Auth; change: (a?: Auth) => void }) {
  const types: Record<string, string> = {
    inherit: 'Inherit auth from parent',
    noauth: 'No Auth',
    bearer: 'Bearer Token',
    basic: 'Basic Auth',
    apikey: 'API Key',
  }
  const type = auth?.type || 'inherit'
  const entries: Row[] = auth?.[type] || []
  const fields: Record<string, string[]> = {
    bearer: ['token'],
    basic: ['username', 'password'],
    apikey: ['key', 'value', 'in'],
  }
  function set(key: string, value: string) {
    change({ type, [type]: [...entries.filter((r) => r.key !== key), { key, value, type: 'string' }] })
  }
  return (
    <div className="auth">
      <label>
        Auth Type
        <select
          value={type}
          onChange={(e) => {
            const type = e.target.value
            change(
              type === 'inherit'
                ? undefined
                : { type, [type]: type === 'apikey' ? [{ key: 'in', value: 'header' }] : [] },
            )
          }}
        >
          {!types[type] && <option>{type}</option>}
          {Object.entries(types).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div>
        {!fields[type] && (
          <p>
            {type === 'inherit'
              ? 'Use the authorization configured on the parent folder or collection.'
              : type === 'noauth'
                ? 'No authorization will be added.'
                : 'Using imported ' + type + ' configuration.'}
          </p>
        )}
        {fields[type]?.map((key) => {
          const value = entries.find((r) => r.key === key)?.value || ''
          return (
            <label key={key}>
              {key === 'in' ? 'Add to' : key}
              {key === 'in' ? (
                <select value={value} onChange={(e) => set(key, e.target.value)}>
                  <option value="header">Header</option>
                  <option value="query">Query Params</option>
                </select>
              ) : (
                <VariableInput
                  type={['token', 'password', 'value'].includes(key) ? 'password' : 'text'}
                  value={value}
                  change={(value) => set(key, value)}
                  placeholder="{{variable}}"
                />
              )}
            </label>
          )
        })}
      </div>
    </div>
  )
}
type EditProps = { entry: Entry; change: (entry: Entry) => void }
function Scripts({ entry, change }: EditProps) {
  const [kind, setKind] = useState('prerequest')
  const events = entry.event || []
  const get = (key: string) =>
    events
      .filter((e) => e.listen === key)
      .map((e) => (Array.isArray(e.script.exec) ? e.script.exec.join('\n') : e.script.exec))
      .join('\n')
  const update = (s: string) =>
    change({
      ...entry,
      event: [
        ...events.filter((e) => e.listen !== kind),
        ...(s ? [{ listen: kind, script: { type: 'text/javascript', exec: s.split('\n') } }] : []),
      ],
    })
  return (
    <div className="scripts">
      <div>
        {['prerequest', 'test'].map((k) => (
          <button className={kind === k ? 'chosen' : ''} onClick={() => setKind(k)} key={k}>
            {k === 'test' ? 'Post-response' : 'Pre-request'}
            {get(k) && <i />}
          </button>
        ))}
        <button
          onClick={() =>
            update(
              (get(kind) ? get(kind) + '\n' : '') +
                (kind === 'test'
                  ? 'pm.test("Status code is 200", () => {\n  pm.response.to.have.status(200);\n});'
                  : 'pm.environment.set("timestamp", Date.now());'),
            )
          }
        >
          <Plus /> Add snippet
        </button>
      </div>
      <Code key={kind} language="javascript" value={get(kind)} change={update} />
    </div>
  )
}

export function Editor({
  entry,
  change,
  parents,
  save,
  send,
  busy,
  code,
  runner,
  settings,
  open,
  children,
  initialTab,
  sideBySide,
}: EditProps & {
  parents: Entry[]
  save: (as: boolean) => void
  send: () => void
  busy: boolean
  code: () => void
  runner: () => void
  settings: () => void
  open: (id: string) => void
  children?: ReactNode
  initialTab?: string
  sideBySide: boolean
}) {
  const req = entry.request
  const [tab, setTab] = useState(
    initialTab || (req ? 'Params' : entry.values ? 'Variables' : 'Overview'),
  )
  const [menu, setMenu] = useState('')
  const [sizes, setSizes] = useState<{ horizontal?: number; vertical?: number }>(() => {
    try {
      return JSON.parse(localStorage.getItem('postie.splitSizes') || '{}')
    } catch {
      return {}
    }
  })
  const direction = sideBySide ? 'vertical' : 'horizontal'
  const size = sizes[direction]
  function resize(value?: number) {
    setMin(false)
    const next = {
      ...sizes,
      [direction]: value === undefined ? undefined : Math.max(15, Math.min(value, 85)),
    }
    setSizes(next)
    localStorage.setItem('postie.splitSizes', JSON.stringify(next))
  }
  const host = useRef<HTMLDivElement>(null)
  const [min, setMin] = useState(false)
  const update = (patch: Partial<NonNullable<Entry['request']>>) =>
    change({ ...entry, request: { ...req!, ...patch } })
  const params = entry.params || parseUrl(req?.url || '')
  const body = req?.body
  const previousBody = useRef(body)
  function selectBody(mode: string) {
    if (mode === 'none') {
      previousBody.current = body
      update({ body: undefined })
      return
    }
    const source = body ?? previousBody.current
    update({
      body: {
        ...source,
        mode,
        ...(source?.disabled ? { disabled: false } : {}),
        ...(mode === 'raw' && !source?.options?.raw
          ? { options: { ...source?.options, raw: { language: 'json' } } }
          : {}),
      },
    })
  }
  const { auto, manual, disabled, omitted } = contentType(entry)
  const generated = !!auto && !manual
  const headerCount = (req?.header.length ?? 0) + Number(generated)
  function toggleAuto(enabled: boolean, restore = false) {
    const profile = entry.protocolProfileBehavior
    const disabledSystemHeaders = { ...profile?.disabledSystemHeaders, 'content-type': !enabled }
    const header = restore
      ? req!.header.map((h) => (isContentType(h) ? { ...h, disabled: true } : h))
      : req!.header
    change({
      ...entry,
      protocolProfileBehavior: { ...profile, disabledSystemHeaders },
      request: { ...req!, header },
    })
  }
  const mode = body?.mode || 'none'
  const language = body?.options?.raw?.language || 'text'
  const tabs = req
    ? ['Params', 'Authorization', 'Headers', 'Body', 'Scripts', 'Settings']
    : entry.values
      ? ['Variables']
      : ['Overview', 'Authorization', 'Scripts', ...(!parents.length ? ['Variables'] : [])]
  const auth = req ? req.auth : entry.auth
  return (
    <div className="editor">
      <div className="requestHead">
        <div className="crumbbar">
          {req ? <Globe className="blue" /> : entry.values ? <Layers /> : <Box />}
          <div className="crumbs">
            {parents.map((n) => (
              <button key={n.id} onClick={() => open(n.id)}>
                {n.name}
                <ChevronRight size={13} />
              </button>
            ))}
            <strong
              onDoubleClick={() => {
                const name = prompt('Rename', entry.name)?.trim()
                if (name) change({ ...entry, name })
              }}
            >
              {entry.name}
            </strong>
          </div>
          <span className="spacer" />
          <div className="split">
            <button title="Save (⌘S)" onClick={() => save(false)}>
              <Save />
              Save
            </button>
            {req && (
              <button title="Save options" onClick={() => setMenu(menu ? '' : 'save')}>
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
              <button title="Generate code" onClick={code}>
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
                  placeholder="Enter URL or paste text"
                  value={req.url}
                  spellCheck={false}
                  autoFocus={!req.url}
                  change={(url) =>
                    change({ ...entry, request: { ...req, url }, params: parseUrl(url, params) })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) send()
                  }}
                />
              </div>
            </div>
            <div className="send split">
              <button onClick={send}>{busy ? 'Cancel' : 'Send'}</button>
              <button title="Send options" onClick={() => setMenu(menu ? '' : 'send')}>
                <ChevronDown />
              </button>
              {menu === 'send' && (
                <div className="menu">
                  <button
                    onClick={() => {
                      setMenu('')
                      runner()
                    }}
                  >
                    <Play /> Run collection
                  </button>
                  <button
                    onClick={() => {
                      setMenu('')
                      code()
                    }}
                  >
                    <CodeXml /> Generate cURL
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        {menu && <div className="dismiss" onClick={() => setMenu('')} />}
      </div>
      <div
        ref={host}
        className={'panes ' + (sideBySide && req ? 'vertical ' : '') + (min ? 'collapsed' : '')}
        style={{ '--req': size === undefined ? undefined : size + '%' } as CSSProperties}
      >
        <div className={'request ' + (!req ? 'full' : '')}>
          <div className="tabs reqTabs">
            {tabs.map((name) => (
              <button key={name} onClick={() => setTab(name)} className={tab === name ? 'active' : ''}>
                {name === 'Settings' ? (
                  <>
                    <span className="settings-label">Settings</span>
                    <Settings2 className="settings-icon" aria-label="Settings" />
                  </>
                ) : (
                  name
                )}
                {name === 'Headers' && !!headerCount && <em>({headerCount})</em>}
                {((name === 'Params' && !!params.length) ||
                  (name === 'Body' && mode !== 'none') ||
                  (name === 'Scripts' && !!entry.event?.length) ||
                  (name === 'Authorization' && auth && auth.type !== 'noauth')) && <i />}
              </button>
            ))}
          </div>
          <div className="request-content">
            {tab === 'Params' && req && (
              <>
                <Rows
                  key="params"
                  rows={params}
                  label="Query Params"
                  change={(params) =>
                    change({
                      ...entry,
                      params,
                      request: { ...req, url: urlWithParams(req.url, params) },
                    })
                  }
                />
                {!!entry.pathVariables?.length && (
                  <Rows
                    rows={entry.pathVariables}
                    label="Path Variables"
                    change={(pathVariables) => change({ ...entry, pathVariables })}
                  />
                )}
              </>
            )}
            {tab === 'Headers' && (
              <Rows
                key="headers"
                rows={req?.header}
                label="Headers"
                generated={
                  generated && (
                    <div className={'gridrow generated ' + (disabled ? 'disabled' : '')}>
                      <span>
                        <input
                          type="checkbox"
                          aria-label="Enable automatic Content-Type"
                          checked={!disabled}
                          onChange={() => toggleAuto(disabled)}
                        />
                      </span>
                      <span>Content-Type</span>
                      <span title={auto}>{auto}</span>
                      <span
                        title={
                          omitted ||
                          (mode === 'formdata'
                            ? 'The multipart boundary is calculated when sending.'
                            : 'Generated from the Body tab when sending a body.')
                        }
                      >
                        {omitted || 'Auto · Body'}
                      </span>
                      <span />
                    </div>
                  )
                }
                change={(header) => update({ header })}
              />
            )}
            {tab === 'Authorization' && (
              <Authorization
                auth={auth}
                change={(auth) => (req ? update({ auth }) : change({ ...entry, auth }))}
              />
            )}
            {tab === 'Scripts' && <Scripts entry={entry} change={change} />}
            {tab === 'Settings' && (
              <div className="inner">
                <button className="soft" onClick={settings}>
                  Request timeout and redirects
                </button>
              </div>
            )}
            {tab === 'Variables' && (
              <Rows
                rows={entry.values || entry.variable}
                label={entry.values ? 'Environment variables' : 'Collection variables'}
                variables
                change={(v) => change({ ...entry, [entry.values ? 'values' : 'variable']: v })}
              />
            )}
            {tab === 'Overview' && (
              <div className="inner">
                {entry.item?.map((n) => (
                  <button className="overview" key={n.id} onClick={() => open(n.id)}>
                    {n.request ? <b className={n.request.method}>{n.request.method}</b> : <Folder />}
                    {n.name}
                  </button>
                ))}
                {!entry.item?.length && <p>This folder is empty. Add a request from the sidebar.</p>}
              </div>
            )}
            {tab === 'Body' && (
              <div className="bodyeditor">
                <div className="modes">
                  {['none', 'formdata', 'urlencoded', 'raw'].map((m) => (
                    <label key={m}>
                      <input type="radio" checked={mode === m} onChange={() => selectBody(m)} />
                      {m === 'formdata' ? 'form-data' : m === 'urlencoded' ? 'x-www-form-urlencoded' : m}
                    </label>
                  ))}
                  {mode === 'raw' && (
                    <Dropdown
                      label="Body format"
                      options={Object.keys(formats)}
                      value={language}
                      change={(language) =>
                        update({
                          body: {
                            ...body!,
                            options: { ...body?.options, raw: { ...body?.options?.raw, language } },
                          },
                        })
                      }
                    >
                      {language.toUpperCase()}
                    </Dropdown>
                  )}
                  {mode === 'raw' && language === 'json' && (
                    <button
                      title="Beautify JSON"
                      onClick={() => {
                        try {
                          update({
                            body: {
                              ...body!,
                              raw: JSON.stringify(JSON.parse(body?.raw || ''), null, 2),
                            },
                          })
                        } catch {
                          alert('This body is not valid JSON.')
                        }
                      }}
                    >
                      <AlignLeft aria-hidden />
                      Beautify
                    </button>
                  )}
                </div>
                {auto && (
                  <div className="bodyType">
                    <button title="View Content-Type in Headers" onClick={() => setTab('Headers')}>
                      <span>Content-Type</span>
                      <code>{manual ? manual.value : disabled ? 'Disabled' : auto}</code>
                      <small>{manual ? 'Manual' : disabled ? '' : omitted || 'Auto'}</small>
                    </button>
                    {(manual || disabled) && (
                      <button className="blue" onClick={() => toggleAuto(true, true)}>
                        Use auto
                      </button>
                    )}
                  </div>
                )}
                {mode === 'none' ? (
                  <p className="center">This request does not have a body.</p>
                ) : mode === 'raw' ? (
                  <Code
                    variables
                    language={language}
                    value={body?.raw || ''}
                    change={(raw) => update({ body: { ...body!, raw } })}
                  />
                ) : ['formdata', 'urlencoded'].includes(mode) ? (
                  <Rows
                    rows={body?.[mode]}
                    label="Fields"
                    change={(rows) => update({ body: { ...body!, [mode]: rows } })}
                  />
                ) : (
                  <p>Imported {mode} body. Local file access is disabled.</p>
                )}
              </div>
            )}
          </div>
        </div>
        {req && (
          <>
            <div
              className="handle"
              role="separator"
              aria-label="Resize request and response"
              aria-orientation={direction}
              tabIndex={0}
              title="Drag to resize or double-click to reset"
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onDoubleClick={() => resize()}
              onKeyDown={(e) => {
                const rect = host.current!.getBoundingClientRect()
                const offset = sideBySide
                  ? e.currentTarget.offsetLeft / rect.width
                  : e.currentTarget.offsetTop / rect.height
                const delta = sideBySide
                  ? { ArrowLeft: -3, ArrowRight: 3 }
                  : { ArrowUp: -3, ArrowDown: 3 }
                const step = delta[e.key as keyof typeof delta]
                if (step) {
                  e.preventDefault()
                  resize(offset * 100 + step)
                }
                if (e.key === 'Home') resize()
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                const rect = host.current!.getBoundingClientRect()
                resize(
                  100 *
                    (sideBySide
                      ? (e.clientX - rect.left) / rect.width
                      : (e.clientY - rect.top) / rect.height),
                )
              }}
            />
            <div
              className={'response ' + (min ? 'min' : '')}
              onDoubleClick={(e) => {
                if (
                  (e.target as Element).closest('.responsebar') &&
                  !(e.target as Element).closest('button')
                )
                  setMin(!min)
              }}
            >
              <div className="responseContent" inert={min}>
                {children}
              </div>
              <button
                className="collapse"
                title={min ? 'Expand response' : 'Collapse response'}
                onClick={() => setMin(!min)}
              >
                <ChevronDown />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
