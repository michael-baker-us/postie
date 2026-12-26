import { Dropdown } from './Dropdown'
import type { Trigger } from './Popover'
import { mod } from './ControlTooltip'
import { useState, useRef, type ReactNode } from 'react'
import {
  BookmarkPlus,
  ChevronDown,
  Trash2,
  Pencil,
  MoreHorizontal,
  Eye,
  EyeOff,
  Plus,
  CodeXml,
  Download,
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
import {
  methods,
  description,
  parseUrl,
  urlWithParams,
  type Row,
  type Entry,
  type Auth,
  type Capture,
} from './model'
import { VariableInput } from './Variables'
import { formats, contentType } from './contentType'
import { Code } from './Code'
import { PaneTabs, SplitView, type Layout } from './SplitView'
import { describeConditions, sourceName } from './captureFields'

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
        <Dropdown
          label="Auth Type"
          options={Object.entries(types[type] ? types : { [type]: type, ...types })}
          value={type}
          change={(type) => {
            change(
              type === 'inherit'
                ? undefined
                : { type, [type]: type === 'apikey' ? [{ key: 'in', value: 'header' }] : [] },
            )
          }}
        />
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
                <Dropdown
                  label="Add to"
                  value={value || 'header'}
                  change={(v) => set(key, v)}
                  options={[
                    ['header', 'Header'],
                    ['query', 'Query Params'],
                  ]}
                />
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
const snippets = {
  prerequest: {
    'Set timestamp': 'pm.environment.set("timestamp", Date.now());',
    'Generate UUID': 'pm.environment.set("uuid", pm.variables.replaceIn("{{$guid}}"));',
    'Add request ID header':
      'pm.request.headers.upsert({ key: "X-Request-ID", value: pm.variables.replaceIn("{{$guid}}") });',
  },
  test: {
    'Check status 200': 'pm.test("Status code is 200", () => {\n  pm.response.to.have.status(200);\n});',
    'Check response time':
      'pm.test("Responds in under 500 ms", () => {\n  pm.expect(pm.response.responseTime).to.be.below(500);\n});',
    'Check JSON body': 'pm.test("Response is JSON", () => {\n  pm.response.to.be.json;\n});',
  },
}
type ScriptKind = keyof typeof snippets
export type RequestView = { tab: string; script: ScriptKind }

function Scripts({
  entry,
  change,
  capture,
  kind,
  setKind,
}: EditProps & {
  capture?: (rule?: Capture) => void
  kind: ScriptKind
  setKind: (kind: ScriptKind) => void
}) {
  const choices: Record<string, string> = snippets[kind]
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
        {(['prerequest', 'test'] as const).map((k) => (
          <button className={kind === k ? 'chosen' : ''} onClick={() => setKind(k)} key={k}>
            {k === 'test' ? 'Post-response' : 'Pre-request'}
            {(get(k) || (k === 'test' && !!entry.captures?.length)) && <i />}
          </button>
        ))}
        <Dropdown
          value=""
          label="Add snippet"
          options={Object.keys(choices)}
          change={(name) => {
            if (choices[name]) update([get(kind), choices[name]].filter(Boolean).join('\n'))
          }}
        >
          <Plus /> Add snippet
        </Dropdown>
      </div>
      <div className="scriptContent">
        {kind === 'test' && entry.request && (
          <div className="captureRules">
            <div>
              <strong>Response variables</strong>
              <button
                className="blue"
                disabled={!capture}
                data-tip={capture ? 'Choose a response field' : 'Send the request first'}
                onClick={() => capture?.()}
              >
                <BookmarkPlus size={15} /> Capture value
              </button>
            </div>
            {entry.captures?.map(({ key, scope, source }, i) => (
              <div key={i}>
                <code>
                  {sourceName(source)} → {'{{' + key + '}}'}
                  {describeConditions(source) && <small>When {describeConditions(source)}</small>}
                </code>
                <small>{scope === 'environment' ? 'Environment' : 'Collection'}</small>
                <button
                  data-tip=""
                  aria-label={
                    capture ? 'Edit capture for ' + key : 'Send the request to edit this capture'
                  }
                  disabled={!capture}
                  onClick={() => capture?.(entry.captures?.[i])}
                >
                  <Pencil size={14} />
                </button>
                <button
                  data-tip=""
                  aria-label={'Remove capture for ' + key}
                  onClick={() =>
                    change({ ...entry, captures: entry.captures?.filter((_, index) => index !== i) })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        <Code key={kind} language="javascript" value={get(kind)} change={update} />
      </div>
    </div>
  )
}

export function Editor({
  entry,
  savedParams,
  change,
  parents,
  save,
  send,
  busy,
  code,
  runner,
  message,
  settings,
  open,
  children,
  requestView,
  layout,
  capture,
}: EditProps & {
  savedParams?: Row[]
  parents: Entry[]
  save: (as: boolean) => void
  send: (download?: boolean) => void
  busy: boolean
  code: Trigger
  runner: () => void
  message: (text: string) => void
  settings: Trigger
  open: (id: string) => void
  children?: ReactNode
  requestView: readonly [RequestView, (view: RequestView) => void]
  capture?: (rule?: Capture) => void
  layout: Layout
}) {
  const req = entry.request
  const localView = useState<RequestView>({
    tab: entry.values ? 'Variables' : 'Overview',
    script: 'prerequest',
  })
  const [view, setView] = req ? requestView : localView
  const setTab = (tab: string) => setView({ ...view, tab })
  const [renaming, setRenaming] = useState(false)
  const [menu, setMenu] = useState('')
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
  function toggleAuto(enabled: boolean) {
    const profile = entry.protocolProfileBehavior
    const disabledSystemHeaders = { ...profile?.disabledSystemHeaders, 'content-type': !enabled }
    change({
      ...entry,
      protocolProfileBehavior: { ...profile, disabledSystemHeaders },
    })
  }
  const mode = body?.mode || 'none'
  const language = body?.options?.raw?.language || 'text'
  const tabs = req
    ? ['Params', 'Authorization', 'Headers', 'Body', 'Scripts', 'Settings']
    : entry.values
      ? ['Variables']
      : ['Overview', 'Authorization', 'Scripts', ...(!parents.length ? ['Variables'] : [])]
  const tab = tabs.includes(view.tab) ? view.tab : tabs[0]
  const auth = req ? req.auth : entry.auth
  return (
    <div className="editor">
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
            {parents.map((n) => (
              <button key={n.id} onClick={() => open(n.id)}>
                {n.name}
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
          <span className="spacer" />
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
                  placeholder="Enter URL or paste text"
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
      <SplitView layout={layout} response={req ? children : undefined}>
        <PaneTabs request>
          {tabs.map((name) => (
            <button
              key={name}
              data-tip={name === 'Settings' ? 'Request settings' : undefined}
              onClick={() => setTab(name)}
              className={tab === name ? 'active' : ''}
            >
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
                (name === 'Scripts' && (!!entry.event?.length || !!entry.captures?.length)) ||
                (name === 'Authorization' && auth && auth.type !== 'noauth')) && <i />}
            </button>
          ))}
        </PaneTabs>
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
                    <span data-tip={auto}>{auto}</span>
                    <span
                      data-tip={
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
          {tab === 'Scripts' && (
            <Scripts
              entry={entry}
              change={change}
              capture={capture}
              kind={view.script}
              setKind={(script) => setView({ ...view, script })}
            />
          )}
          {tab === 'Settings' && (
            <div className="inner">
              <button className="soft" {...settings}>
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
              {!entry.item?.length && (
                <p>
                  This {parents.length ? 'folder' : 'collection'} is empty. Add a request from the
                  sidebar.
                </p>
              )}
            </div>
          )}
          {tab === 'Body' && (
            <div className="bodyeditor">
              <div className="payloadToolbar modes">
                <div className="segmented bodyModes" role="radiogroup" aria-label="Body type">
                  {['none', 'formdata', 'urlencoded', 'raw'].map((m) => (
                    <label key={m} className={mode === m ? 'chosen' : undefined}>
                      <input
                        type="radio"
                        name="bodyMode"
                        aria-label={m === 'urlencoded' ? 'x-www-form-urlencoded' : undefined}
                        value={m}
                        checked={mode === m}
                        onChange={() => selectBody(m)}
                      />
                      {m === 'urlencoded' && <span className="encodingPrefix">x-www-form-</span>}
                      {m === 'formdata' ? 'form-data' : m}
                    </label>
                  ))}
                </div>
                {mode === 'raw' && (
                  <div className="payloadActions">
                    <Dropdown
                      label="Body format"
                      options={Object.keys(formats).map((key) => [key, key.toUpperCase()])}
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
                    {language === 'json' && (
                      <button
                        data-tip="Beautify JSON"
                        aria-label="Beautify"
                        onClick={() => {
                          try {
                            update({
                              body: {
                                ...body!,
                                raw: JSON.stringify(JSON.parse(body?.raw || ''), null, 2),
                              },
                            })
                          } catch {
                            message('Cannot beautify this body. Check the JSON syntax.')
                          }
                        }}
                      >
                        <AlignLeft aria-hidden />
                        Beautify
                      </button>
                    )}
                  </div>
                )}
              </div>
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
      </SplitView>
    </div>
  )
}
