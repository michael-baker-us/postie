import { ArrowDownToLine, Box, Check, ChevronsDownUp, Folder, Globe, Layers, Plus } from 'lucide-react'
import { CodeSnippet } from '../editor/CodeSnippet'
import { isDemo } from '../api'
import type { Requests } from '../editor/useRequests'
import { Runner } from '../runner/Runner'
import { cmd } from '../ui/ControlTooltip'
import { Modal } from '../ui/Modal'
import { EntryForm } from '../workspace/EntryForm'
import { Exporter } from '../workspace/Exporter'
import { Importer } from '../workspace/Importer'
import { SearchBox } from '../workspace/SearchBox'
import { KeepTabsOption } from '../workspace/SidebarControls'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import { WorkspacePicker } from '../workspace/WorkspacePicker'
import { footerShortcuts } from './footerShortcuts'
import type { AppProps } from './session'
import { SettingsPanel } from './SettingsPanel'
import { ThemePicker } from './Themes'
import type { AppSettings } from './useSettings'

const labels: Record<string, string> = {
  move: 'Move to',
  new: 'Create new',
  request: 'Save request',
  folder: 'New folder',
  collection: 'New collection',
  environment: 'New environment',
  rename: 'Rename',
  delete: 'Delete',
  import: 'Import',
  export: 'Export for Newman',
  search: 'Search Postie',
  run: 'Collection Runner',
  themes: 'Color theme',
  settings: 'Settings',
  requestSettings: 'Settings',
  shortcuts: 'Keyboard shortcuts',
  code: 'Code snippet',
  more: 'Workspace actions',
  workspace: 'Local workspaces',
  local: 'Local workspaces',
  env: 'Select environment',
  peek: 'Environment variables',
  close: 'Unsaved changes',
}
const shortcuts = [
  ['Undo', 'Z'],
  ['Redo', 'Shift + Z'],
  ['New request', 'N'],
  ['Save', 'S'],
  ['Send', 'Enter'],
  ['Search', 'K'],
  ['Import', 'I'],
  ['Open settings', ','],
]

type Props = {
  workspace: WorkspaceState
  actions: WorkspaceActions
  requests: Requests
  settings: AppSettings
  running: boolean
  setRunning: (running: boolean) => void
  switchTo: AppProps['switchTo']
}

export function AppDialogs(props: Props) {
  const { dialog, close } = props.actions
  if (!dialog || dialog === 'capture') return null
  return (
    <Modal name={dialog} title={labels[dialog]} close={close} wide={dialog === 'run'}>
      <DialogContent {...props} />
    </Modal>
  )
}

function DialogContent({
  workspace,
  actions,
  requests,
  settings,
  running,
  setRunning,
  switchTo,
}: Props) {
  const {
    ws,
    items,
    folders,
    env,
    environment,
    drafts,
    entry,
    changes,
    workspaceName,
    renameWorkspace,
    history,
    variables,
    message,
    navigation,
  } = workspace
  const { active, open, tabBehavior, tabState } = workspace.tabs
  const { section, changeCollectionView } = navigation
  const { dialog, close, action, target, importFiles } = actions
  const { config, theme } = settings
  const { busy, execute, results, cookies } = requests
  if (isDemo && ['import', 'export', 'workspace', 'local'].includes(dialog))
    return (
      <div className="form">
        <strong>Temporary demo workspace</strong>
        <p>
          Try the sample API, capture variables and run collections in this tab. Reload to start over.
        </p>
        <p>
          Use the local app for real HTTP requests, scripts, file imports and exports, and workspaces on
          disk.
        </p>
        <a
          href="https://github.com/michael-baker-us/postie#quick-start"
          target="_blank"
          rel="noreferrer"
        >
          Run Postie locally ↗
        </a>
      </div>
    )
  switch (dialog) {
    case 'import':
      return <Importer importFiles={importFiles} />
    case 'search':
      return <SearchBox items={items} open={open} />
    case 'run':
      return (
        <Runner
          ws={ws}
          group={target && folders.find(({ node }) => node.id === target.id)}
          env={env}
          drafts={drafts}
          config={config}
          execute={execute}
          running={setRunning}
        />
      )
    case 'new':
    case 'more':
      return (
        <div className="choices">
          {dialog === 'more' && section === 'Collections' && (
            <KeepTabsOption mode={tabBehavior} dismiss={close} />
          )}
          <button onClick={() => action('scratch')}>
            <Globe />
            HTTP request
          </button>
          <button onClick={() => action('collection')}>
            <Box />
            Collection
          </button>
          <button disabled={!folders.length} onClick={() => action('folder')}>
            <Folder />
            Folder
          </button>
          <button onClick={() => action('environment')}>
            <Layers />
            Environment
          </button>
          {dialog === 'more' && (
            <button onClick={() => action('import')}>
              <ArrowDownToLine />
              Import
            </button>
          )}
          {dialog === 'more' && section === 'Collections' && (
            <button
              onClick={() => {
                changeCollectionView('collections')
                close()
              }}
            >
              <ChevronsDownUp />
              Collapse all
            </button>
          )}
        </div>
      )
    case 'shortcuts':
      return (
        <div className="form shortcutList">
          <strong>General</strong>
          {shortcuts.map(([label, key]) => (
            <div className="shortcut" key={key}>
              {label}
              <kbd>
                {cmd} {key}
              </kbd>
            </div>
          ))}
          <strong>Footer</strong>
          {Object.values(footerShortcuts).map(({ label, keys }) => (
            <div className="shortcut" key={keys}>
              {label}
              <kbd>{keys}</kbd>
            </div>
          ))}
        </div>
      )
    case 'env':
      return (
        <div className="choices">
          {[{ id: '', name: 'No environment' }, ...ws.environments].map((n) => (
            <button key={n.id} aria-current={env === n.id} onClick={() => action('activate', n)}>
              <Layers />
              <span>{n.name}</span>
              {env === n.id && <Check className="blue" />}
            </button>
          ))}
          <button onClick={() => action('environment')}>
            <Plus />
            New environment
          </button>
        </div>
      )
    case 'peek':
      return (
        <div className="form">
          <strong>
            <Layers size={15} />
            {environment?.name || 'No environment'}
          </strong>
          {!!environment && !environment.values?.length && <p>No variables in this environment.</p>}
          <div className="scroll">
            {environment?.values?.map((r, i) => (
              <div className={'shortcut' + (r.disabled ? ' disabled' : '')} key={i}>
                <span>{r.key}</span>
                <code>{r.type === 'secret' || r.secret ? '••••••' : r.value}</code>
              </div>
            ))}
          </div>
          {environment ? (
            <button className="soft" onClick={() => open(environment.id)}>
              Edit environment
            </button>
          ) : (
            <button onClick={() => action('env')}>Select environment</button>
          )}
        </div>
      )
    case 'workspace':
    case 'local':
      return (
        <WorkspacePicker
          workspace={ws}
          name={workspaceName}
          busy={busy || running || !!changes.pending}
          close={close}
          rename={renameWorkspace}
          switchTo={(next) =>
            switchTo(next, {
              ws,
              drafts,
              tabs: tabState,
              active,
              history,
              results,
              cookies: cookies.current,
              variables: variables.current,
              stacks: changes.stacks,
            })
          }
        />
      )
    case 'themes':
      return <ThemePicker theme={theme} close={close} />
    case 'settings':
    case 'requestSettings':
      return (
        <SettingsPanel
          settings={settings}
          navigation={navigation}
          actions={actions}
          tabBehavior={tabBehavior}
          clearCookies={() => {
            cookies.current = undefined
            message('Session cookies cleared')
          }}
        />
      )
    case 'export':
      return target && <Exporter ws={ws} target={target} close={close} message={message} />
    case 'code':
      return entry?.request && <CodeSnippet entry={entry} environment={environment} origin={ws.origin} />
    default:
      return <EntryForm key={dialog} folders={folders} actions={actions} />
  }
}
