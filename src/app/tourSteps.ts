import type { ReactNode } from 'react'
import { isDemo } from '../api'
import { parseUrl, type Entry } from '../model'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { FooterAction } from './footerShortcuts'
import { revealCollections, workspaceSteps } from './workspaceTour'

export type TourStep = {
  section: string
  title: string
  text: string
  target: string
  history?: boolean
  related?: string
  fallback?: string
  detail?: ReactNode
  example?: string
  shortcut?: FooterAction
  action?: { label: string; run: () => void; advance?: boolean }
  unavailable?: string
}

function footerSteps(workspace: WorkspaceState): TourStep[] {
  const {
    navigation: { section, sidebar, setSidebarMode },
    tabs,
  } = workspace
  const showCollections = revealCollections(workspace)
  function footer(shortcut: FooterAction, title: string, text: string, action?: TourStep['action']) {
    return {
      section: 'Footer',
      target: `footer [data-footer="${action ? 'sidebar' : shortcut}"]`,
      shortcut: action ? undefined : shortcut,
      title,
      text,
      action,
    }
  }
  return [
    footer(
      'sidebar',
      'Show or hide the sidebar',
      'Badges count open tabs, including pinned and grouped ones. Click here to cycle through the full sidebar, rail only and editor only.',
    ),
    footer(
      'view',
      'Cycle the collection tree',
      !showCollections
        ? 'Click through collections only, all folders, then your custom view. Postie remembers the branches you opened. Switching views clears active filters.'
        : 'Open Collections in the full sidebar to reveal the tree button. It cycles between collections, all folders and your last custom view.',
      showCollections,
    ),
    footer(
      'preview',
      'Keep tabs open',
      showCollections
        ? 'Open Collections in the full sidebar to reveal this switch. By default, clicking through requests reuses one preview tab.'
        : tabs.tabBehavior.keepTabsOpen
          ? 'On · Each request you open from Collections gets its own tab. Turn this off to browse in one reusable preview tab. Existing tabs stay open.'
          : 'Off · Click two unopened requests in Collections. The second replaces the italic preview. Double-click, edit or send to keep it. Turn this on to keep every tab.',
      !sidebar && section === 'Collections'
        ? { label: 'Expand sidebar', run: () => setSidebarMode('full') }
        : showCollections,
    ),
    footer(
      'sharing',
      'Share tabs across rail sections',
      workspace.navigation.shareTabs
        ? 'On · Browse any section without leaving the current tab. Turn this off to show only tabs from the selected section. Your other tabs stay open.'
        : 'Off · Each rail section remembers its own tabs. Turn this on to see all open tabs together and keep the current tab visible as you browse.',
    ),
    footer(
      'grouping',
      'Group open tabs',
      'In Collections, cycle between collection groups, folder groups and your custom groups. Click a group name to expand it. In custom mode, right-click a tab to group or pin it.',
      tabs.showCollections ? undefined : showCollections,
    ),
    footer(
      'console',
      'Inspect the console',
      'Open the console after sending a request to see its URL, status, timing and script logs. Drag the top edge to resize it. Click again to hide it.',
    ),
    footer(
      'orientation',
      'Change the split direction',
      'Stack the request above the response or place them side by side. Switch back and forth to see how Postie keeps your split ratio.',
    ),
    footer(
      'ratio',
      'Restore your split ratio',
      'Drag the divider and watch the percentages here. Click to split 50/50, then click again to restore your custom size. Drag to either edge to collapse a pane.',
    ),
    footer(
      'workspace',
      isDemo ? 'Explore the browser demo' : 'Find your workspace files',
      isDemo
        ? 'Open this menu for the local setup link. This demo resets on reload. Run Postie locally for real requests, custom scripts and saved files.'
        : 'Open the workspace picker to find the folder on disk, switch projects or reload files after a Git pull. Save your drafts before reloading.',
    ),
    footer(
      'shortcuts',
      'Find a keyboard shortcut',
      'Open the shortcut list for common actions. Hover over any footer button to see its shortcut.',
    ),
    footer(
      'fonts',
      'Choose your fonts',
      'Preview a font by hovering or using the arrow keys. Click to save separate choices for the interface and code. Reset fonts restores both defaults.',
    ),
    footer(
      'size',
      'Adjust the app size',
      'Cycle through small, medium and large. This changes text, icons and spacing together. Medium is the default.',
    ),
  ]
}

export function tourSteps(
  workspace: WorkspaceState,
  openEnvironment: () => void,
  edit: (entry: Entry) => void,
  previousRequest?: string,
): TourStep[] {
  const { entry, environment, navigation, tabs, info, newTab } = workspace
  const editing = !!entry?.values
  const picker = '.environment button:first-child'
  const sample = '{{postieOrigin}}/demo/products?limit=2'
  const request = entry?.request
  const back =
    previousRequest &&
    (workspace.drafts[previousRequest] ||
      tabs.historyEntries[previousRequest] ||
      tabs.ids.includes(previousRequest))
      ? previousRequest
      : undefined
  const environmentTarget =
    navigation.sidebarMode === 'hidden'
      ? picker
      : navigation.sidebar && navigation.section === 'Environments'
        ? 'aside .tree, aside:not(:has(.tree)) [aria-label="New environment"]'
        : 'nav [data-section="Environments"]'

  return [
    {
      section: 'Requests',
      target: 'header .search',
      title: 'Find a request',
      text: 'Type here to find requests, scripts, responses and logs. Choose a source below the search bar, or try status:200 in:console after sending a request. Use All steps to jump to a topic.',
    },
    {
      section: 'Requests',
      target: '.tabstrip [aria-label="New request"]',
      title: 'Create a new request',
      text: 'Click the plus beside your tabs for a blank GET request. You can also choose New → HTTP request. Your other tabs stay open.',
      action: { label: 'Open a blank request', run: () => newTab(), advance: true },
    },
    {
      section: 'Requests',
      target: '.sendbar .address',
      title: 'Build the request',
      text: 'Pick a method and enter a URL. Try this GET against the sample API. Open Params to see how the query string becomes editable rows.',
      example: sample,
      action:
        request && !info && !request.url && request.method === 'GET'
          ? {
              label: 'Use sample URL',
              run: () =>
                edit({
                  ...entry,
                  params: parseUrl(sample, entry.params),
                  request: { ...request, url: sample },
                }),
            }
          : undefined,
    },
    {
      section: 'Requests',
      target: '.sendbar .send',
      title: 'Send a request',
      text: isDemo
        ? 'Click Send. Check the status, time and response body. Change limit to 1 in Params and send again to see a single product.'
        : 'Check the URL, then click Send to contact that API. Inspect the status, time and response body. The arrow beside Send lets you download the response.',
    },
    {
      section: 'Requests',
      target: '.response .captureButton',
      title: 'Reuse a response value',
      text: 'Click Capture value, pick a response field and name the variable. For arrays, add conditions to match an item even if its position changes.',
      unavailable: 'Send a request and open the response body to capture a field.',
    },
    {
      section: 'Requests',
      target: '.requestHead:has(.sendbar) .crumbbar .split',
      title: 'Save a request',
      text: info
        ? 'Save updates this request. To keep the original, use the arrow → Save as…, give the copy a name and choose its collection or folder.'
        : 'Click Save, enter a name and choose a collection or folder under Save to. If you have no collections yet, create one first, then return to this tab and save.',
    },
    {
      section: 'Environments',
      target: picker,
      title: 'Select an environment',
      text: 'Pick the values your requests should use. Choose New environment to create a set, give it a name and save. The eye beside the picker previews the active values.',
    },
    {
      section: 'Environments',
      target: editing ? '.editor .rows .gridtable, .editor .rows .bulk' : environmentTarget,
      title: 'Edit an environment',
      text: editing
        ? 'Change a value or add pageSize in the blank row and enter 2 under Value. Keep it checked, then click Save above the table. Choose this environment in the picker to use it.'
        : navigation.sidebarMode === 'hidden'
          ? 'Open the sidebar from the bottom left, choose Environments and click a name. You can also open the editor directly below.'
          : 'Choose Environments in the sidebar, then click a name to edit its variables. The picker controls which environment your requests use.',
      action: editing
        ? back
          ? { label: 'Back to request', run: () => tabs.open(back), advance: true }
          : undefined
        : { label: environment ? 'Edit ' + environment.name : 'New environment', run: openEnvironment },
    },
    {
      section: 'Environments',
      target: '.sendbar .address',
      title: 'Use a variable in a URL',
      text: 'Type {{ in a URL or body and choose a variable from the suggestions. With pageSize saved in the active environment, try replacing the numeric limit.',
      example: '?limit={{pageSize}}',
    },
    {
      section: 'Sending and testing',
      target: '[data-tour-tab="Body"]',
      title: 'Choose a body format',
      text: 'Choose raw JSON or form data. Postie sets Content-Type unless you supply it. Switch requests while Body is open and the editor stays on Body.',
    },
    {
      section: 'Sending and testing',
      target: '[data-tour-tab="Scripts"]',
      title: 'Add a test',
      text: isDemo
        ? 'Open Scripts to explore pre-request and post-response snippets. Only the built-in checks run in this demo.'
        : 'Open Scripts and select Add snippet for examples of pre-request setup, response checks and retries.',
    },
    {
      section: 'Sending and testing',
      target: '[aria-label="Generate code"]',
      title: 'Copy as cURL',
      text: 'Generate a command with variable names or include the active values. Review resolved values for secrets before sharing.',
    },
    {
      section: 'Sending and testing',
      target: 'nav [data-section="Runner"]',
      fallback: 'header .runner',
      title: 'Run a collection',
      text: 'Each saved configuration opens in its own tab. Use + to prepare another run while the first runs. Drag requests into run order without changing Collections. Record history to compare runs.',
    },
    ...workspaceSteps(workspace, edit),
    ...footerSteps(workspace),
    {
      section: 'Appearance',
      target: 'header .themeButtons',
      title: 'Choose your theme',
      text: 'Use the arrow to preview themes, or switch between light and dark. You can reopen this guide anytime from Tour.',
    },
  ]
}
