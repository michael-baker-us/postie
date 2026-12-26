import { useEffect, useState, type ReactNode } from 'react'
import { AppWindow, Box, Check, ChevronsDownUp, Folder, FolderTree, Group, ListTree } from 'lucide-react'
import type { TabGrouping } from './tabGroups'

export type TabBehavior = {
  keepTabsOpen: boolean
  toggle: () => void
  keep: (id: string) => void
}

export function FooterButton({
  label,
  expanded,
  opensDialog,
  onClick,
  children,
}: {
  label: string
  expanded?: boolean
  opensDialog?: boolean
  onClick: () => void
  children: ReactNode
}) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!show) return
    function dismiss(event: KeyboardEvent) {
      if (event.key === 'Escape') setShow(false)
    }
    window.addEventListener('keydown', dismiss)
    return () => window.removeEventListener('keydown', dismiss)
  }, [show])
  return (
    <div className="footerButton">
      <button
        aria-label={label}
        aria-expanded={expanded}
        aria-haspopup={opensDialog ? 'dialog' : undefined}
        onPointerEnter={() => setShow(true)}
        onPointerLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        onClick={() => {
          setShow(!opensDialog)
          onClick()
        }}
      >
        {children}
      </button>
      {show && (
        <div className="splitTip" role="tooltip">
          <strong>{label}</strong>
        </div>
      )}
    </div>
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
  const [hint, setHint] = useState<Hint>()
  const groups = groupViews[grouping]
  const { name, action, next, Icon } = collectionViews[view ?? 'manual']
  const label = filtered ? 'Clear filter and ' + action.toLowerCase() : action
  function hints(control: Hint) {
    return {
      'aria-describedby': hint === control ? 'sidebar-tip' : undefined,
      onPointerEnter: () => setHint(control),
      onPointerLeave: () => setHint(undefined),
      onFocus: () => setHint(control),
      onBlur: () => setHint(undefined),
    }
  }
  return (
    <div
      className="sidebarControls"
      role="group"
      aria-label="Sidebar settings"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setHint(undefined)
      }}
    >
      {view && (
        <div className="collectionView">
          <button
            aria-label={label}
            {...hints('view')}
            onClick={() => {
              change(next)
              setHint('view')
            }}
          >
            <Icon size={16} />
          </button>
          {hint === 'view' && (
            <div className="splitTip" id="sidebar-tip" role="tooltip">
              <strong>{filtered ? 'Filtered results' : name}</strong>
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
            {...hints('preview')}
            onClick={() => {
              tabs.toggle()
              setHint('preview')
            }}
          >
            <AppWindow size={16} />
          </button>
          {hint === 'preview' && (
            <div className="splitTip" id="sidebar-tip" role="tooltip">
              <strong>Keep tabs open · {tabs.keepTabsOpen ? 'On' : 'Off'}</strong>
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
          {...hints('grouping')}
          onClick={() => {
            changeGrouping(groups.next)
            setHint('grouping')
          }}
        >
          <groups.Icon size={16} />
        </button>
        {hint === 'grouping' && (
          <div className="splitTip" id="sidebar-tip" role="tooltip">
            <strong>{groups.name}</strong>
            <div aria-hidden="true">{groups.action}</div>
          </div>
        )}
      </div>
    </div>
  )
}
