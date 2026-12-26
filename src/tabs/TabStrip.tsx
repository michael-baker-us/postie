import { ChevronDown, Eye, Layers, Plus } from 'lucide-react'
import { mod } from '../ui/ControlTooltip'
import type { Popup } from '../ui/Popover'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import { OpenTabs } from './OpenTabs'

export function TabStrip({
  tabStrip,
  actions,
  workspace,
  popup,
}: {
  tabStrip: React.RefObject<HTMLDivElement | null>
  actions: WorkspaceActions
  workspace: WorkspaceState
  popup: Popup
}) {
  const { ws, drafts, environment, tabs, newTab, removeTabs } = workspace
  const { active, tabNodes, shownTabs, grouping, open, pinTab, tabBehavior } = tabs
  const { action, closeTab } = actions
  return (
    <div className="tabstrip" ref={tabStrip}>
      <OpenTabs
        entries={tabNodes}
        collections={ws.collections}
        active={active}
        drafts={drafts}
        open={open}
        close={closeTab}
        key={grouping}
        state={shownTabs}
        auto={tabs.auto}
        pin={pinTab}
        setState={tabs.updateTabs}
        tabBehavior={tabBehavior}
        newTab={newTab}
        closeTabs={removeTabs}
      />
      <button
        data-tip=""
        aria-label="New request"
        aria-keyshortcuts={mod + '+N'}
        onClick={() => action('scratch')}
      >
        <Plus size={18} />
      </button>
      <div className="spacer" />
      <div className="environment">
        <button {...popup('env')}>
          <Layers size={16} />
          <span>{environment?.name || 'No environment'}</span>
          <ChevronDown size={14} />
        </button>
        <button data-tip="" aria-label="Environment quick look" {...popup('peek')}>
          <Eye size={17} />
        </button>
      </div>
    </div>
  )
}
