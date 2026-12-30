import { Folder, Settings2 } from 'lucide-react'
import type { Destination } from '../search/query'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { parseUrl, urlWithParams, type Capture } from '../model'
import type { Trigger } from '../ui/Popover'
import type { AppSettings } from '../app/useSettings'
import { Authorization } from './Authorization'
import { BodyEditor } from './BodyEditor'
import { contentType } from './contentType'
import { requestTabs, type RequestView, type UpdateRequest } from './editorTypes'
import { RequestBar, type BarProps } from './RequestBar'
import { Rows } from './Rows'
import { Scripts } from './Scripts'
import { PaneTabs, SplitView } from './SplitView'

export function Editor({
  searchTarget,
  message,
  settings,
  children,
  requestView,
  controls,
  capture,
  ...bar
}: BarProps & {
  searchTarget?: Destination
  message: (text: string) => void
  settings: Trigger
  children?: ReactNode
  requestView: readonly [RequestView, (view: RequestView) => void]
  capture?: (rule?: Capture) => void
  controls: Pick<AppSettings, 'layout' | 'manual' | 'toggleLayout' | 'consoleOpen' | 'showConsole'>
}) {
  const { layout, consoleOpen, showConsole } = controls
  const { entry, change, parents, open } = bar
  const req = entry.request
  const localView = useState<RequestView>({
    tab: entry.values ? 'Variables' : 'Overview',
    script: 'prerequest',
  })
  const [view, setView] = req ? requestView : localView
  useLayoutEffect(() => {
    if (searchTarget?.kind === 'entry' && searchTarget.id === entry.id && searchTarget.tab)
      setView({ tab: searchTarget.tab, script: searchTarget.script ?? view.script })
  }, [searchTarget])
  const setTab = (tab: string) => setView({ ...view, tab })
  const update: UpdateRequest = (patch) => change({ ...entry, request: { ...req!, ...patch } })
  const params = entry.params || parseUrl(req?.url || '')
  const body = req?.body
  const previousBody = useRef(body)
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
  const tabs = req
    ? requestTabs
    : entry.values
      ? ['Variables']
      : ['Overview', 'Authorization', 'Scripts', ...(!parents.length ? ['Variables'] : [])]
  const tab = tabs.includes(view.tab) ? view.tab : tabs[0]
  const auth = req ? req.auth : entry.auth
  return (
    <div className="editor">
      <RequestBar {...bar} params={params} update={update} split={controls} />
      <SplitView layout={layout} response={req ? children : undefined}>
        <PaneTabs request>
          {tabs.map((name) => (
            <button
              key={name}
              data-tour-tab={name}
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
              consoleOpen={consoleOpen}
              toggleConsole={() => showConsole(!consoleOpen)}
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
            <BodyEditor body={body} previousBody={previousBody} update={update} message={message} />
          )}
        </div>
      </SplitView>
    </div>
  )
}
