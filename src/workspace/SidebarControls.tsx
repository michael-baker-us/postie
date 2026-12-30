import {
  AppWindow,
  Box,
  Check,
  ChevronsDownUp,
  Folder,
  FolderTree,
  Group,
  ListTree,
  Link2,
  Unlink2,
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
import type { WorkspaceState } from './useWorkspace'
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

export function KeepTabsOption({
  mode,
  dismiss,
  shortcut,
}: {
  mode: TabBehavior
  dismiss?: () => void
  shortcut?: boolean
}) {
  return (
    <button
      aria-pressed={mode.keepTabsOpen}
      aria-keyshortcuts={shortcut ? footerShortcuts.preview.aria : undefined}
      onClick={() => {
        mode.toggle()
        dismiss?.()
      }}
    >
      <AppWindow size={16} />
      Keep tabs open
      {shortcut ? (
        <ShortcutKey action="preview" />
      ) : (
        mode.keepTabsOpen && <Check size={14} className="blue" aria-hidden="true" />
      )}
    </button>
  )
}

export type CollectionView = 'manual' | 'collections' | 'folders'
export const collectionViews = {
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

export const groupViews = {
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
type ControlProps = Pick<WorkspaceState, 'navigation' | 'tabs'>
type Location = 'footer' | 'strip' | 'menu'

function useControlHints(location: Location, id: string) {
  const { hint, show, triggers } = useFooterTooltip()
  function hints(control: 'sharing' | 'preview' | 'view' | 'grouping', activate: () => void) {
    return {
      'data-footer': location === 'footer' ? control : undefined,
      'aria-keyshortcuts': footerShortcuts[control].aria,
      'aria-describedby': hint === control ? id : undefined,
      ...(location === 'menu' ? {} : triggers(control)),
      onClick(event: MouseEvent<HTMLButtonElement>) {
        // A shortcut can remove the focused grouping option when sharing turns off.
        if (location === 'menu' && control === 'sharing')
          event.currentTarget.focus({ preventScroll: true })
        if (location !== 'menu' && event.isTrusted) show(control)
        activate()
      },
    }
  }
  return { hint, hints }
}

export function CollectionViewButton({
  navigation,
  footer = false,
}: {
  navigation: ControlProps['navigation']
  footer?: boolean
}) {
  const { collectionView, filteringCollections: filtered, changeCollectionView } = navigation
  const id = footer ? 'footer-tree-tip' : 'sidebar-tree-tip'
  const { hint, hints } = useControlHints(footer ? 'footer' : 'strip', id)
  const { name, action, next, Icon } = collectionViews[collectionView]
  const label = filtered ? 'Clear filter and ' + action.toLowerCase() : action
  return (
    <div className="collectionView">
      <button aria-label={label} {...hints('view', () => changeCollectionView(next))}>
        <Icon size={16} />
      </button>
      {hint === 'view' && (
        <div className="splitTip" id={id} role="tooltip">
          <strong>{filtered ? 'Filtered results' : name}</strong>
          <ShortcutKey action="view" />
          <div aria-hidden="true">{label}</div>
        </div>
      )}
    </div>
  )
}

export function SidebarControls({ navigation, tabs }: ControlProps) {
  const { sidebar, section } = navigation
  const behavior = sidebar ? tabs.tabBehavior : undefined
  const { hint, hints } = useControlHints('footer', 'sidebar-view-tip')
  return (
    <div className="sidebarControls" role="group" aria-label="Sidebar settings">
      {sidebar && section === 'Collections' && <CollectionViewButton navigation={navigation} footer />}
      {behavior && (
        <div className="previewToggle">
          <button
            aria-label="Keep tabs open"
            aria-pressed={behavior.keepTabsOpen}
            {...hints('preview', behavior.toggle)}
          >
            <AppWindow size={16} />
          </button>
          {hint === 'preview' && (
            <div className="splitTip" id="sidebar-view-tip" role="tooltip">
              <strong>Keep tabs open · {behavior.keepTabsOpen ? 'On' : 'Off'}</strong>
              <ShortcutKey action="preview" />
              <div>
                {behavior.keepTabsOpen
                  ? 'Each item opens in its own tab. Turn this off to reuse one preview per section.'
                  : 'Each section reuses one preview tab. Turn this on to keep every tab open.'}
              </div>
            </div>
          )}
        </div>
      )}
      <TabControls location="footer" navigation={navigation} tabs={tabs} />
    </div>
  )
}

export function TabControls({ navigation, tabs, location }: ControlProps & { location: Location }) {
  const { shareTabs, toggleSharedTabs } = navigation
  const { grouping, showCollections, changeGrouping } = tabs
  const id = location === 'footer' ? 'sidebar-tip' : 'tab-controls-tip'
  const { hint, hints } = useControlHints(location, id)
  const groups = groupViews[grouping]
  const controls = [
    {
      key: 'sharing' as const,
      label: footerShortcuts.sharing.label,
      name: 'Shared tabs · ' + (shareTabs ? 'On' : 'Off'),
      detail: shareTabs
        ? 'All sections use one tab bar. Turn off to show only the current section’s tabs.'
        : 'Each section has its own tabs. Turn on to keep every tab visible as you browse.',
      Icon: shareTabs ? Link2 : Unlink2,
      activate: toggleSharedTabs,
      active: shareTabs,
    },
    {
      key: 'grouping' as const,
      label: groups.action,
      name: groups.name,
      detail: groups.action,
      Icon: groups.Icon,
      activate: () => changeGrouping(groups.next),
      active: grouping !== 'custom',
    },
  ]
  // The strip is right-aligned. Keep sharing against the environment picker
  // when the optional grouping button appears or disappears.
  if (location === 'strip') controls.reverse()
  return controls.map(({ key, label, name, detail, Icon, activate, active }) => {
    const sharing = key === 'sharing'
    if (!sharing && !showCollections) return null
    return (
      <div key={key} className={sharing ? 'tabSharing' : 'tabGrouping'}>
        <button
          aria-label={label}
          aria-pressed={sharing ? active : undefined}
          aria-description={location === 'menu' && !sharing ? name : undefined}
          className={!sharing && active ? 'auto' : undefined}
          {...hints(key, activate)}
        >
          <Icon size={16} />
          {location === 'menu' && (
            <>
              <span>
                {name}
                {!sharing && <small>{detail}</small>}
              </span>
              <ShortcutKey action={key} />
            </>
          )}
        </button>
        {hint === key && (
          <div className="splitTip" id={id} role="tooltip">
            <strong>{name}</strong>
            <ShortcutKey action={key} />
            <div aria-hidden={!sharing}>{detail}</div>
          </div>
        )}
      </div>
    )
  })
}
