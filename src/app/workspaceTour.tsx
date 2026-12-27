import { AppWindow, Pin } from 'lucide-react'
import { isDemo } from '../api'
import { parseUrl, urlWithParams, type Entry } from '../model'
import { tabIds } from '../tabs/tabGroups'
import { cmd, mod } from '../ui/ControlTooltip'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { TourStep } from './tourSteps'

export function revealCollections({ navigation }: WorkspaceState) {
  if (navigation.sidebar && navigation.section === 'Collections') return
  return {
    label: 'Show collections',
    run() {
      navigation.setSection('Collections')
      navigation.setSidebarMode('full')
    },
  }
}

export function workspaceSteps(workspace: WorkspaceState, edit: (entry: Entry) => void): TourStep[] {
  const { entry, info, tabs, drafts, changes, parents } = workspace
  const show = revealCollections(workspace)
  const { active, shownTabs, grouping } = tabs
  const pinned = tabIds(shownTabs.pinned).includes(active)
  const dirty = Object.hasOwn(drafts, active)
  const inTree = info && !entry?.values
  const tab = '.tabRows .current'
  const sidebar = show ? '[data-footer="sidebar"]' : 'aside .filterButton'
  const row = !show && inTree ? 'aside .tree.selected' : undefined
  // When a dirty item is folded away, follow the dot on its visible ancestor.
  const folded = parents.map((n) => `.tree[data-tree-id="${CSS.escape(n.id)}"]:has(.treeUnsaved.inside)`)
  const sample = isDemo && inTree && !dirty && !changes.redo && entry?.request
  const section = 'Tabs and Collections'
  return [
    {
      section,
      title: 'Match a tab to its sidebar row',
      target: tab,
      fallback: sidebar,
      related: row,
      text: 'Click a blue icon in Collections to jump to its tab, even inside a collapsed group. Try a different icon and watch both highlights follow. Italic names are previews.',
      detail: (
        <div className="tourLegend">
          <span>
            <AppWindow size={15} /> Open tab
          </span>
          <span>
            <Pin size={15} /> Pinned
          </span>
          <em>Preview</em>
        </div>
      ),
      action: show,
    },
    {
      section,
      title: 'Pin a tab or a whole group',
      target: tab,
      related: row,
      text: pinned
        ? 'Pinned · Look for the matching pin in Collections. This tab stays on the left when you scroll. Right-click the tab or group to unpin it.'
        : 'Right-click a tab and choose Pin tab. Its sidebar icon changes to a pin. You can also right-click a group label and choose Pin group to keep its tabs together.',
      action: show,
    },
    {
      section,
      title: 'Reorder or group tabs',
      target: '.tabRows',
      text:
        grouping === 'custom'
          ? 'Drag to the blue line to reorder. Pause over another tab until you see Drop to group, then release to name the group. Hold Shift to reorder without grouping. Collections stay in place.'
          : 'Click a group label to fold its tabs. Switch back to custom groups in the footer to drag tabs into a new order or pause over a tab to group them.',
    },
    {
      section,
      title: 'Spot unsaved changes',
      target: tab,
      fallback: sidebar,
      related: dirty && row ? [row, ...folded].join(', ') : row,
      text: !inTree
        ? 'Open a saved request in Collections and edit its URL. A new request gets a sidebar row after its first save.'
        : dirty
          ? 'The dot on the tab matches the one in Collections. Collapse the folder to see a hollow dot on the parent. Save or undo the edit to clear it.'
          : 'Edit a saved request and watch both the tab and its sidebar row. Collapse its folder to see where the change is hiding.',
      detail: (
        <div className="tourLegend">
          <span>
            <i className="treeUnsaved" /> Unsaved
          </span>
          <span>
            <i className="treeUnsaved inside" /> Hidden edit
          </span>
        </div>
      ),
      action:
        show ??
        (sample
          ? {
              label: 'Try an unsaved URL edit',
              run() {
                const params = [...(entry.params ?? parseUrl(sample.url)), { key: 'tour', value: '1' }]
                edit({
                  ...entry,
                  params,
                  request: { ...sample, url: urlWithParams(sample.url, params) },
                })
              },
            }
          : undefined),
    },
    {
      section,
      title: 'Undo and redo across tabs',
      target: 'header .changeButtons',
      fallback: 'header',
      history: true,
      related: row,
      text: 'Edit a URL, switch tabs and click Undo to return to the edit. Redo reapplies it without resending the request. Undo also works on saved changes and moves.',
      detail: (
        <div className="tourHistory">
          <span>Undo</span>
          <span>{changes.undo || 'No changes yet'}</span>
          <kbd>{cmd} Z</kbd>
          <span>Redo</span>
          <span>{changes.redo || 'Nothing to redo'}</span>
          <kbd>{mod === 'Meta' ? '⇧⌘ Z' : 'Ctrl Shift Z'}</kbd>
        </div>
      ),
    },
    {
      section,
      title: 'Filter by tab status',
      target: sidebar,
      text: 'Choose Pinned and Unsaved together to find pinned items with edits. Add a name or URL to narrow the list. Clear the filters to restore the tree.',
      action: show,
    },
    {
      section,
      title: 'Move requests and folders',
      target: show ? sidebar : 'aside .tree',
      fallback: sidebar,
      text: 'Drop onto a folder to nest an item or use the line to reorder. Drag a collection inside another to turn it into a folder. Move it back to the top level to reverse it. Moves save immediately.',
      action: show,
    },
  ]
}
