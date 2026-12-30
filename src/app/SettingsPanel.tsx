import {
  ChevronRight,
  Keyboard,
  HardDrive,
  Layers,
  Monitor,
  PanelsTopLeft,
  Search,
  Send,
  SquareSplitVertical,
  X,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { requestTabs, responseFormats, responseModes, responseTabs } from '../editor/editorTypes'
import { TimeoutField } from '../ui/NumberField'
import { collectionViews, groupViews } from '../workspace/SidebarControls'
import { sidebarWidth } from '../workspace/useSidebar'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import { consoleMinimum, consoleSize } from './ConsolePanel'
import { Choice, SizeSlider, SplitSetting, StatusFilters, Toggle } from './SettingControls'
import { settingSections } from './settingSections'
import type { AppSettings } from './useSettings'

const icons = {
  Appearance: Monitor,
  'Sidebar & tabs': PanelsTopLeft,
  Layout: SquareSplitVertical,
  Requests: Send,
  Responses: Layers,
  Workspace: HardDrive,
}
type Section = keyof typeof settingSections

export function SettingsPanel({
  settings,
  actions,
  workspace,
  clearCookies,
  initialSection,
}: {
  settings: AppSettings
  actions: WorkspaceActions
  workspace: WorkspaceState
  clearCookies: () => void
  initialSection?: string
}) {
  const { dialog, dialogSet } = actions
  const {
    navigation,
    tabs,
    requestView: [view, setView],
  } = workspace
  const { tabBehavior } = tabs
  const { config, setConfig, autocomplete, setAutocomplete, response, consoleOpen, consoleMaximum } =
    settings
  const [query, setQuery] = useState(initialSection ?? (dialog === 'requestSettings' ? 'Requests' : ''))
  const filter = useRef<HTMLInputElement>(null)
  const words = query.toLowerCase().trim().split(/\s+/)
  const groups: Record<Section, ReactNode> = {
    Appearance: (
      <>
        <button className="themeSetting" onClick={() => dialogSet('themes')}>
          Color theme <span>{settings.theme.current.name}</span>
          <ChevronRight size={14} />
        </button>
        <button className="themeSetting" onClick={() => dialogSet('fonts')}>
          Fonts{' '}
          <span>
            {settings.fonts.names.ui} · {settings.fonts.names.code}
          </span>
          <ChevronRight size={14} />
        </button>
        <Choice
          label="App size"
          value={settings.appSize}
          change={settings.setAppSize}
          options={['Small', 'Medium', 'Large']}
        />
      </>
    ),
    Requests: (
      <>
        <TimeoutField value={config.timeout} save={(timeout) => setConfig({ ...config, timeout })} />
        <Toggle
          label="Automatically follow redirects"
          checked={config.redirects}
          change={() => setConfig({ ...config, redirects: !config.redirects })}
        />
        <Toggle
          label="Variable autocomplete"
          checked={autocomplete}
          change={() => setAutocomplete(!autocomplete)}
        />
        <Choice
          label="Request tab"
          value={view.tab}
          options={requestTabs}
          change={(tab) => setView({ ...view, tab })}
        />
        <Choice
          label="Script tab"
          value={view.script}
          options={[
            ['prerequest', 'Pre-request'],
            ['test', 'Post-response'],
          ]}
          change={(script) => setView({ ...view, script })}
        />
        <button className="soft" onClick={clearCookies}>
          Clear session cookies
        </button>
      </>
    ),
    'Sidebar & tabs': (
      <>
        <Choice
          label="Sidebar"
          value={navigation.sidebarMode}
          change={navigation.setSidebarMode}
          options={[
            ['full', 'Full sidebar'],
            ['rail', 'Navigation rail only'],
            ['hidden', 'Hidden'],
          ]}
        />
        <SizeSlider
          label="Sidebar width"
          value={navigation.width}
          min={sidebarWidth.min}
          max={navigation.maxWidth}
          change={navigation.setWidth}
          reset={() => navigation.setWidth(sidebarWidth.initial)}
        />
        <small>Width scales with app size and available space.</small>
        <Choice
          label="Collection tree"
          value={navigation.collectionView}
          change={navigation.changeCollectionView}
          options={[
            ['manual', collectionViews.manual.name],
            ['collections', collectionViews.collections.name],
            ['folders', collectionViews.folders.name],
          ]}
        />
        {navigation.filteringCollections && (
          <small>Changing the tree view clears collection filters.</small>
        )}
        <StatusFilters navigation={navigation} />
        <Choice
          label="Tab grouping"
          value={tabs.collectionGrouping}
          change={tabs.changeGrouping}
          options={[
            ['custom', groupViews.custom.name],
            ['collection', 'By collection'],
            ['folder', 'By folder'],
          ]}
        />
        <Toggle
          label="Show tree lines in Collections"
          checked={navigation.showTreeLines}
          change={() => navigation.setShowTreeLines(!navigation.showTreeLines)}
        />
        <Toggle
          label="Keep tabs open when browsing the sidebar"
          checked={tabBehavior.keepTabsOpen}
          change={tabBehavior.toggle}
        />
        <Toggle
          label="Share tabs across rail sections"
          checked={navigation.shareTabs}
          change={navigation.toggleSharedTabs}
        />
      </>
    ),
    Layout: (
      <>
        <Toggle
          label="Two-pane view (side by side)"
          checked={settings.sideBySide}
          change={settings.toggleLayout}
        />
        <SplitSetting settings={settings} />
        <Toggle
          label="Show console"
          checked={consoleOpen}
          change={() => settings.showConsole(!consoleOpen)}
        />
        {consoleOpen && (
          <SizeSlider
            label="Console height"
            value={consoleSize(settings.consoleHeight, consoleMaximum)}
            min={consoleMinimum}
            max={Math.floor(consoleMaximum)}
            change={settings.setConsoleHeight}
            reset={() => settings.setConsoleHeight(null)}
          />
        )}
      </>
    ),
    Responses: (
      <>
        <Choice
          label="Response tab"
          value={response.tab[0]}
          options={responseTabs}
          change={response.tab[1]}
        />
        <Choice
          label="Body view"
          value={response.mode[0]}
          options={responseModes}
          change={response.mode[1]}
        />
        <Choice
          label="Pretty format"
          value={response.format[0]}
          options={responseFormats}
          change={response.format[1]}
        />
        <Toggle
          label="Wrap lines in Pretty and Raw"
          checked={response.wrap[0]}
          change={() => response.wrap[1](!response.wrap[0])}
        />
      </>
    ),
    Workspace: (
      <>
        <Choice
          label="Active environment"
          value={workspace.env}
          options={[
            ['', 'No environment'],
            ...workspace.ws.environments.map((e): [string, string] => [e.id, e.name]),
          ]}
          change={workspace.setEnv}
        />
        <button className="themeSetting" onClick={() => dialogSet('local')}>
          <HardDrive size={15} /> Workspace details <ChevronRight size={14} />
        </button>
        <button className="themeSetting" onClick={() => dialogSet('shortcuts')}>
          <Keyboard size={15} /> Keyboard shortcuts <ChevronRight size={14} />
        </button>
      </>
    ),
  }
  const matches = (Object.keys(groups) as Section[]).filter((section) => {
    const text = (section + ' ' + settingSections[section]).toLowerCase()
    return words.every((word) => text.includes(word))
  })
  return (
    <>
      <div className="settingsFilter">
        <Search size={15} />
        <input
          ref={filter}
          type="search"
          aria-label="Search settings"
          placeholder="Search settings"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            data-tip=""
            aria-label="Clear settings search"
            onClick={() => {
              setQuery('')
              filter.current?.focus()
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="form settingsList">
        {!matches.length && <p role="status">No matching settings. Try “tabs” or “split”.</p>}
        {matches.map((section) => {
          const Icon = icons[section]
          return (
            <section key={section} aria-label={section}>
              <h3>
                <Icon size={15} />
                {section}
              </h3>
              {groups[section]}
            </section>
          )
        })}
      </div>
    </>
  )
}
