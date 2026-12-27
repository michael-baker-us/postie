import { ChevronDown, Eye, FileCode2, Layers, Play, Plus, X } from 'lucide-react'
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
  const { action, closeTab, runner, specs } = actions
  const { runnerTab } = workspace.navigation
  const selected = runnerTab === 'active'
  return (
    <div className="tabstrip" ref={tabStrip}>
      {runnerTab && (
        <div className={'runnerTab' + (selected ? ' current' : '')}>
          <button
            aria-current={selected || undefined}
            aria-label="Collection Runner"
            onClick={() => runner.activate()}
          >
            <Play size={14} />
            <span>{runner.running ? 'Running…' : 'Collection Runner'}</span>
          </button>
          <button
            data-tip=""
            aria-label="Close runner"
            disabled={runner.locked}
            onClick={runner.dismiss}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {workspace.navigation.specTab && (
        <div className={'runnerTab' + (specs.visible ? ' current' : '')}>
          <button
            aria-current={specs.visible || undefined}
            aria-label="API specs"
            onClick={() => workspace.navigation.setSection('Specs')}
          >
            <FileCode2 size={14} /> Specs
          </button>
          <button data-tip="" aria-label="Close specs" onClick={specs.dismiss}>
            <X size={14} />
          </button>
        </div>
      )}
      <OpenTabs
        entries={tabNodes}
        collections={ws.collections}
        active={selected || specs.visible ? '' : active}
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
      {!specs.visible && !selected && (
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
      )}
    </div>
  )
}
