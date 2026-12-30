import { lazy, Suspense, useRef, useState } from 'react'
import { isDemo } from '../api'
import { newRequest, type Entry } from '../model'
import { CaptureForm } from '../capture/Capture'
import { useCapture } from '../capture/useCapture'
import { Editor } from '../editor/Editor'
import { parseCurl } from '../editor/curl'
import { Response } from '../editor/Response'
import { useRequests } from '../editor/useRequests'
import { VariableProvider } from '../editor/Variables'
import { ToolPanels } from './ToolPanels'
import { SearchBox } from '../search/SearchBox'
import { useSearchTarget } from '../search/useSearchTarget'
import { TabStrip } from '../tabs/TabStrip'
import { ControlTooltip } from '../ui/ControlTooltip'
import { popoverTrigger, type PopoverName } from '../ui/Popover'
import { sameEntry } from '../workspace/drafts'
import { EmptySection } from '../workspace/EmptySection'
import { Sidebar } from '../workspace/Sidebar'
import { useWorkspace } from '../workspace/useWorkspace'
import { useWorkspaceActions } from '../workspace/useWorkspaceActions'
import { Footer, Header } from './AppChrome'
import { AppDialogs } from './AppDialogs'
import { ConsolePanel } from './ConsolePanel'
import type { AppProps } from './session'
import { useSettings } from './useSettings'
import { useShortcuts } from './useShortcuts'

const HelpCenter = lazy(() => import('../help/HelpCenter'))
const GuidedTour = lazy(() => import('./GuidedTour').then((m) => ({ default: m.GuidedTour })))

export function App(props: AppProps) {
  const { initial, session, switchTo } = props
  const tabStrip = useRef<HTMLDivElement>(null)
  const [dialog, dialogSet] = useState('')
  const [tour, setTour] = useState(location.hash === '#tour')
  const [toast, notify] = useState('')
  const timer = useRef<number>(0)
  function message(text: string) {
    notify(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 3500)
  }
  function popup(name: PopoverName) {
    return popoverTrigger(name, dialog, dialogSet)
  }
  function close() {
    dialogSet('')
  }

  const settings = useSettings()
  const {
    theme,
    appSize,
    autocomplete,
    layout,
    consoleOpen,
    showConsole,
    consoleHeight,
    setConsoleHeight,
  } = settings
  const workspace = useWorkspace(props, close, message)
  const {
    ws,
    workspaceName,
    navigation,
    tabs,
    changes,
    entry,
    drafts,
    env,
    environment,
    history,
    setHistory,
    parents,
    collectionRows,
    info,
    requestView,
    updateDraft,
  } = workspace
  const { section, sidebarMode, width } = navigation
  const { active, shownTabs, open, keepOpen } = tabs
  const actions = useWorkspaceActions(workspace, dialog, dialogSet, close)
  const { action, save, moveInTree, runner, specs } = actions
  const inRunner = runner.visible
  const showEditor = !inRunner && !specs.visible
  const requests = useRequests(workspace, session, settings.config, actions)
  const { busy, sending, send, results } = requests
  const { capture, captureSource, captureLine, setCaptureLine, saveCapture } = useCapture(
    workspace,
    actions,
  )
  const result = results[active]
  const capturing = dialog === 'capture'
  const historyBlocked = busy || runner.running || inRunner || specs.visible || !!dialog

  function openFromSidebar(id: string, browse?: boolean) {
    open(id, { browse: !!browse })
    if (isDemo && window.innerWidth < 700) navigation.setSidebarMode('hidden')
  }

  function edit(next: Entry) {
    if (!entry || sameEntry(next, entry)) return
    changes.record({ label: 'edit ' + entry.name, edit: active })
    keepOpen(active)
    updateDraft(next, workspace.savedEntry)
  }

  function pasteCurl(text: string) {
    try {
      const request = parseCurl(text)
      // Reuse a fresh scratch tab without overwriting existing requests or edits.
      if (entry && !workspace.savedEntry && sameEntry(entry, { ...newRequest(), id: entry.id }))
        edit({ ...request, id: entry.id })
      else action('scratch', request)
    } catch (e) {
      message(e instanceof Error ? e.message : String(e))
    }
  }

  function switchWorkspace(next: AppProps['initial'], destination?: AppProps['destination']) {
    switchTo(
      next,
      {
        ws,
        drafts,
        tabs: tabs.tabState,
        tools: tabs.tools,
        active: tabs.activeCollection,
        historyEntries: tabs.historyEntries,
        activeHistory: tabs.activeHistory,
        history,
        results,
        cookies: requests.cookies.current,
        variables: workspace.variables.current,
        stacks: changes.stacks,
      },
      destination,
    )
  }

  const search = useSearchTarget(workspace, actions, settings, props.destination)
  const footer = useShortcuts(actions, send, changes, historyBlocked)
  return (
    <div
      className="app"
      data-theme={theme.displayed.id}
      data-mode={theme.displayed.mode}
      data-size={appSize}
      style={settings.fonts.style}
      inert={changes.pending === 'restore'}
    >
      <ControlTooltip />
      {isDemo && (
        <div className="demoNotice">
          <strong>Browser demo</strong>
          <span>Sample requests only. Custom scripts are off. Changes reset on reload.</span>
          <a
            href="https://github.com/michael-baker-us/postie#quick-start"
            target="_blank"
            rel="noreferrer"
          >
            Run locally ↗
          </a>
        </div>
      )}
      <Header
        tour={tour}
        showRunner={sidebarMode === 'hidden'}
        toggleTour={() => setTour(!tour)}
        workspaceName={workspaceName}
        popup={popup}
        changes={changes}
        historyBlocked={historyBlocked}
        action={action}
        theme={theme}
      >
        <SearchBox
          actions={actions}
          workspace={workspace}
          results={results}
          sessions={props.sessions}
          settings={settings}
          select={({ ws: next, destination }) => {
            if (next.workspaceId === ws.workspaceId) search.select(destination)
            else if (busy || runner.locked || changes.pending)
              message('Wait for the current operation to finish before switching workspaces.')
            else switchWorkspace(next, destination)
          }}
        />
      </Header>
      <div
        className="layout"
        data-sidebar={sidebarMode}
        style={{ '--side': width / 16 + 'rem' } as React.CSSProperties}
      >
        <Sidebar
          navigation={navigation}
          counts={tabs.counts}
          runner={runner}
          specs={specs}
          current={active}
          tabs={shownTabs}
          unsaved={new Set(Object.keys(drafts))}
          roots={section === 'Environments' ? ws.environments : ws.collections}
          open={openFromSidebar}
          openHistory={tabs.openHistory}
          action={action}
          more={popup('more')}
          move={moveInTree}
          env={env}
          history={history}
          historySource={workspace.historySource}
          historyPreview={shownTabs.previewIds?.map((id) => tabs.historyEntries[id]).find(Boolean)}
        />
        <main>
          <TabStrip tabStrip={tabStrip} workspace={workspace} actions={actions} popup={popup} />
          <ToolPanels
            workspace={workspace}
            actions={actions}
            requests={requests}
            config={settings.config}
          />
          {showEditor &&
            (entry ? (
              <VariableProvider
                enabled={autocomplete}
                dynamic={initial.dynamicVariables}
                origin={initial.origin}
                environment={environment?.values}
                collection={collectionRows}
              >
                <Editor
                  key={active}
                  searchTarget={search.target}
                  requestView={requestView}
                  layout={layout}
                  entry={entry}
                  savedParams={info?.node.params}
                  pasteCurl={pasteCurl}
                  parents={parents}
                  open={open}
                  save={save}
                  send={send}
                  busy={busy}
                  code={popup('code')}
                  message={message}
                  runner={() => action('run', entry.item ? entry : parents[0])}
                  settings={popup('requestSettings')}
                  capture={
                    result?.code && !result?.filename && !busy ? (rule) => capture({ rule }) : undefined
                  }
                  change={edit}
                >
                  <Response
                    preferences={settings.response}
                    searchTarget={search.target}
                    result={result}
                    busy={sending}
                    capture={capture}
                    capturing={capturing}
                    captureLine={capturing ? captureLine : undefined}
                  />
                </Editor>
              </VariableProvider>
            ) : (
              <EmptySection
                navigation={navigation}
                hasHistory={!!history.length}
                action={action}
                startRun={() => runner.open({})}
              />
            ))}
          {capturing && entry && result && (
            <CaptureForm
              key={captureSource.id}
              highlight={setCaptureLine}
              result={result}
              pick={captureSource}
              environment={environment}
              collection={collectionRows ?? []}
              rules={entry.captures}
              draft={!!drafts[active] || !info}
              close={close}
              save={saveCapture}
            />
          )}
        </main>
      </div>
      {consoleOpen && (
        <ConsolePanel
          maximum={settings.consoleMaximum}
          setMaximum={settings.setConsoleMaximum}
          tabStrip={tabStrip}
          height={consoleHeight}
          resize={setConsoleHeight}
          close={() => showConsole(false)}
          clear={() => setHistory([])}
        >
          {history.map((r, i) => (
            <pre key={i}>
              {r.method} {r.url} · {r.code} {r.ms} ms{'\n'}
              {[...r.logs, r.error].filter(Boolean).join('\n')}
            </pre>
          ))}
          {!history.length && <p>Send a request to view logs.</p>}
        </ConsolePanel>
      )}

      <Footer
        footer={footer}
        requestVisible={showEditor && !!entry?.request}
        navigation={navigation}
        tabs={tabs}
        settings={settings}
        popup={popup}
      />
      {tour && (
        <Suspense fallback={null}>
          <GuidedTour
            workspace={workspace}
            openEnvironment={() =>
              environment ? openFromSidebar(environment.id) : action('environment')
            }
            edit={edit}
            paused={!!dialog}
            close={() => setTour(false)}
          />
        </Suspense>
      )}
      {dialog === 'help' && (
        <Suspense fallback={null}>
          <HelpCenter
            close={close}
            touring={tour}
            startTour={() => {
              close()
              setTour(true)
            }}
          />
        </Suspense>
      )}
      <AppDialogs
        settingsSection={search.target?.kind === 'panel' ? search.target.section : undefined}
        workspace={workspace}
        actions={actions}
        settings={settings}
        requests={requests}
        switchWorkspace={switchWorkspace}
      />
      {toast && (
        <div className="toast" role="status" onClick={() => notify('')}>
          {toast}
        </div>
      )}
    </div>
  )
}
