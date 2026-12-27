import {
  AppWindow,
  Box,
  Check,
  ChevronsDownUp,
  Folder,
  FolderTree,
  Group,
  ListTree,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import type { MouseEvent, ReactNode } from 'react'
import {
  footerShortcuts,
  ShortcutKey,
  useFooterTooltip,
  type FooterAction,
} from '../app/footerShortcuts'
import type { TabGrouping } from '../tabs/tabGroups'
import type { Trigger } from '../ui/Popover'

export type TabBehavior = {
  keepTabsOpen: boolean
  toggle: () => void
  keep: (id: string) => void
}

export function FooterButton({
  shortcut,
  label,
  expanded,
  active,
  onClick,
  children,
  ...popupProps
}: Partial<Trigger> & {
  shortcut: FooterAction
  label: string
  expanded?: boolean
  active?: boolean
  onClick: () => void
  children: ReactNode
}) {
  const opensDialog = !!popupProps['aria-haspopup']
  const { hint, show, triggers } = useFooterTooltip()
  return (
    <div className="footerButton">
      <button
        data-footer={shortcut}
        className={active ? 'active' : undefined}
        aria-label={label}
        aria-keyshortcuts={footerShortcuts[shortcut].aria}
        aria-expanded={expanded}
        {...popupProps}
        {...triggers(shortcut)}
        onClick={(event) => {
          show(!opensDialog && event.isTrusted ? shortcut : undefined)
          onClick()
        }}
      >
        {children}
      </button>
      {hint === shortcut && !popupProps['aria-expanded'] && (
        <div className="splitTip" role="tooltip">
          <strong>{label}</strong>
          <ShortcutKey action={shortcut} />
        </div>
      )}
    </div>
  )
}

const sidebarModes = {
  full: { action: 'Collapse sidebar', next: 'rail', Icon: PanelLeft },
  rail: { action: 'Hide navigation rail', next: 'hidden', Icon: PanelLeftClose },
  hidden: { action: 'Expand sidebar', next: 'full', Icon: PanelLeftOpen },
} as const
export type SidebarMode = keyof typeof sidebarModes

export function SidebarButton({
  mode,
  change,
}: {
  mode: SidebarMode
  change: (mode: SidebarMode) => void
}) {
  const { action, next, Icon } = sidebarModes[mode]
  return (
    <FooterButton
      shortcut="sidebar"
      label={action}
      expanded={mode === 'full'}
      active={mode !== 'full'}
      onClick={() => change(next)}
    >
      <Icon size={15} />
    </FooterButton>
  )
}

export function KeepTabsOption({ mode, dismiss }: { mode: TabBehavior; dismiss?: () => void }) {
  return (
    <button
      aria-pressed={mode.keepTabsOpen}
      onClick={() => {
        mode.toggle()
        dismiss?.()
      }}
    >
      <AppWindow size={16} />
      Keep tabs open
      {mode.keepTabsOpen && <Check size={14} className="blue" aria-hidden="true" />}
    </button>
  )
}

export type CollectionView = 'manual' | 'collections' | 'folders'
const collectionViews = {
  manual: {
    name: 'Custom view',
    action: 'Show collections only',
    next: 'collections',
    Icon: ChevronsDownUp,
  },
  collections: {
    name: 'Collections only',
    action: 'Show all folders',
    next: 'folders',
    Icon: FolderTree,
  },
  folders: {
    name: 'Collections and folders',
    action: 'Restore custom view',
    next: 'manual',
    Icon: ListTree,
  },
} as const

const groupViews = {
  custom: {
    name: 'Custom tab groups',
    action: 'Group tabs by collection',
    next: 'collection',
    Icon: Group,
  },
  collection: {
    name: 'Tabs grouped by collection',
    action: 'Group tabs by folder',
    next: 'folder',
    Icon: Box,
  },
  folder: {
    name: 'Tabs grouped by folder',
    action: 'Restore custom tab groups',
    next: 'custom',
    Icon: Folder,
  },
} as const
type Hint = 'preview' | 'view' | 'grouping'

export function SidebarControls({
  tabs,
  grouping,
  changeGrouping,
  view,
  filtered,
  change,
}: {
  tabs?: TabBehavior
  grouping: TabGrouping
  changeGrouping: (mode: TabGrouping) => void
  view?: CollectionView
  filtered: boolean
  change: (view: CollectionView) => void
}) {
  const { hint, show, triggers } = useFooterTooltip()
  const groups = groupViews[grouping]
  const { name, action, next, Icon } = collectionViews[view ?? 'manual']
  const label = filtered ? 'Clear filter and ' + action.toLowerCase() : action
  function hints(control: Hint, activate: () => void) {
    return {
      'data-footer': control,
      'aria-keyshortcuts': footerShortcuts[control].aria,
      'aria-describedby': hint === control ? 'sidebar-tip' : undefined,
      ...triggers(control),
      onClick(event: MouseEvent) {
        if (event.isTrusted) show(control)
        activate()
      },
    }
  }
  return (
    <div className="sidebarControls" role="group" aria-label="Sidebar settings">
      {view && (
        <div className="collectionView">
          <button aria-label={label} {...hints('view', () => change(next))}>
            <Icon size={16} />
          </button>
          {hint === 'view' && (
            <div className="splitTip" id="sidebar-tip" role="tooltip">
              <strong>{filtered ? 'Filtered results' : name}</strong>
              <ShortcutKey action="view" />
              <div aria-hidden="true">{label}</div>
            </div>
          )}
        </div>
      )}
      {tabs && (
        <div className="previewToggle">
          <button
            aria-label="Keep tabs open"
            aria-pressed={tabs.keepTabsOpen}
            {...hints('preview', tabs.toggle)}
          >
            <AppWindow size={16} />
          </button>
          {hint === 'preview' && (
            <div className="splitTip" id="sidebar-tip" role="tooltip">
              <strong>Keep tabs open · {tabs.keepTabsOpen ? 'On' : 'Off'}</strong>
              <ShortcutKey action="preview" />
              <div>
                {tabs.keepTabsOpen
                  ? 'Each request opens in its own tab. Turn this off to reuse one preview tab.'
                  : 'Collections reuses one preview tab. Turn this on to keep each request open.'}
              </div>
            </div>
          )}
        </div>
      )}
      <div className="tabGrouping">
        <button
          aria-label={groups.action}
          className={grouping !== 'custom' ? 'auto' : undefined}
          {...hints('grouping', () => changeGrouping(groups.next))}
        >
          <groups.Icon size={16} />
        </button>
        {hint === 'grouping' && (
          <div className="splitTip" id="sidebar-tip" role="tooltip">
            <strong>{groups.name}</strong>
            <ShortcutKey action="grouping" />
            <div aria-hidden="true">{groups.action}</div>
          </div>
        )}
      </div>
    </div>
  )
}
