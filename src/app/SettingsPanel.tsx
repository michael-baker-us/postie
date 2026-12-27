import { ChevronDown } from 'lucide-react'
import { TimeoutField } from '../ui/NumberField'
import type { TabBehavior } from '../workspace/SidebarControls'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import type { AppSettings } from './useSettings'

export function SettingsPanel({
  settings,
  actions,
  navigation,
  tabBehavior,
  clearCookies,
}: {
  settings: AppSettings
  actions: WorkspaceActions
  navigation: WorkspaceState['navigation']
  tabBehavior: TabBehavior
  clearCookies: () => void
}) {
  const { dialog, dialogSet, action } = actions
  const { showTreeLines, setShowTreeLines } = navigation
  const { theme, config, setConfig, autocomplete, setAutocomplete, sideBySide, toggleLayout } = settings
  return (
    <div className="form">
      {dialog === 'settings' && (
        <>
          <button className="soft themeSetting" onClick={() => dialogSet('themes')}>
            Color theme
            <span>{theme.current.name}</span>
            <ChevronDown size={14} />
          </button>
          <button className="soft themeSetting" onClick={() => dialogSet('fonts')}>
            Fonts
            <span>
              {settings.fonts.names.ui} · {settings.fonts.names.code}
            </span>
            <ChevronDown size={14} />
          </button>
        </>
      )}
      <TimeoutField value={config.timeout} save={(timeout) => setConfig({ ...config, timeout })} />
      <label className="check">
        <input
          type="checkbox"
          checked={config.redirects}
          onChange={() => setConfig({ ...config, redirects: !config.redirects })}
        />
        Automatically follow redirects
      </label>
      <label className="check">
        <input type="checkbox" checked={autocomplete} onChange={() => setAutocomplete(!autocomplete)} />
        Variable autocomplete
      </label>
      <label className="check">
        <input type="checkbox" checked={sideBySide} onChange={toggleLayout} />
        Two-pane view (side by side)
      </label>
      <label className="check">
        <input type="checkbox" checked={tabBehavior.keepTabsOpen} onChange={tabBehavior.toggle} />
        Keep tabs open when browsing Collections
      </label>
      <label className="check">
        <input type="checkbox" checked={navigation.shareTabs} onChange={navigation.toggleSharedTabs} />
        Share tabs across rail sections
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={showTreeLines}
          onChange={(event) => setShowTreeLines(event.target.checked)}
        />
        Show tree lines in Collections
      </label>
      <button className="soft" onClick={clearCookies}>
        Clear session cookies
      </button>
      <button className="soft" onClick={() => action('local')}>
        Workspace details
      </button>
    </div>
  )
}
