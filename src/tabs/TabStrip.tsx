import { ChevronDown, Eye, Layers, Plus, SlidersHorizontal } from 'lucide-react'
import { mod } from '../ui/ControlTooltip'
import type { Popup } from '../ui/Popover'
import { TabControls } from '../workspace/SidebarControls'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import { OpenTabs } from './OpenTabs'

// A menu action can free up room for both buttons. Keep the menu anchored
// until it's dismissed or the workspace itself gets wider.
function openTabSettingsRef(button: HTMLButtonElement | null) {
  if (!button) return
  const strip = button.closest<HTMLElement>('.tabstrip')!
  const width = strip.clientWidth
  strip.dataset.keepTabMenu = ''
  const observer = new ResizeObserver(() => {
    if (strip.clientWidth > width) delete strip.dataset.keepTabMenu
  })
  observer.observe(strip)
  return () => {
    observer.disconnect()
    const focused = document.activeElement === button
    delete strip.dataset.keepTabMenu
    // Escape restores focus to the trigger, which may now be hidden or removed.
    if (focused)
      queueMicrotask(() => {
        if (!button.getClientRects().length)
          strip.querySelector<HTMLButtonElement>('.tabSharing button')?.focus({ preventScroll: true })
      })
  }
}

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
  const { ws, environment, tabs, newTab, removeTabs } = workspace
  const { active, tabNodes, shownTabs, grouping, open, pinTab, tabBehavior } = tabs
  const { action, closeTab, runner } = actions
  const { showCollections } = tabs
  const tabSettings = popup('tabSettings')
  const menuOpen = tabSettings['aria-expanded']
  const { shareTabs, section } = workspace.navigation
  // With no active tab, the controls follow the section being browsed.
  const rail = active ? tabs.rail : section
  return (
    <div className="tabstrip" ref={tabStrip}>
      <OpenTabs
        entries={tabNodes}
        collections={ws.collections}
        active={active}
        dirty={(id) => tabs.unsaved.has(id) || !!runner.views[id]?.dirty}
        tools={tabs.tools}
        locked={runner.isLocked}
        runningId={runner.runningId}
        open={open}
        close={closeTab}
        key={(shareTabs ? 'shared' : rail) + grouping}
        state={shownTabs}
        auto={tabs.auto}
        pin={pinTab}
        setState={tabs.updateTabs}
        tabBehavior={tabBehavior}
        newTab={showCollections ? newTab : undefined}
        closeTabs={(ids) => {
          if (runner.guard(ids)) removeTabs(ids)
        }}
      />
      {rail === 'Runner' ? (
        <button data-tip="" aria-label="New runner tab" onClick={() => runner.open({})}>
          <Plus size={18} />
        </button>
      ) : rail === 'Specs' ? (
        <button data-tip="" aria-label="Import another spec" onClick={() => action('specImport')}>
          <Plus size={18} />
        </button>
      ) : (
        showCollections && (
          <button
            data-tip=""
            aria-label="New request"
            aria-keyshortcuts={mod + '+N'}
            onClick={() => action('scratch')}
          >
            <Plus size={18} />
          </button>
        )
      )}
      <div className="tabControls" role="group" aria-label="Tab controls">
        <TabControls location="strip" navigation={workspace.navigation} tabs={tabs} />
        {/* Keep the popover anchored if turning off sharing removes the grouping option. */}
        {(showCollections || menuOpen) && (
          <button
            ref={menuOpen ? openTabSettingsRef : undefined}
            data-tip=""
            aria-label="Tab settings"
            {...tabSettings}
          >
            <SlidersHorizontal size={16} />
          </button>
        )}
      </div>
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
