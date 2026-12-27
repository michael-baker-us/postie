import {
  ALargeSmall,
  ArrowDownToLine,
  ChevronDown,
  Compass,
  CircleHelp,
  FolderOpen,
  HardDrive,
  Keyboard,
  Play,
  Plus,
  Settings,
  SquareTerminal,
  Type,
} from 'lucide-react'
import { SplitControls } from '../editor/SplitControls'
import { isDemo } from '../api'
import type { Action } from '../model'
import { mod } from '../ui/ControlTooltip'
import type { Popup } from '../ui/Popover'
import { ChangeButtons } from '../workspace/changeHistory'
import { FooterButton, SidebarButton, SidebarControls } from '../workspace/SidebarControls'
import type { WorkspaceState } from '../workspace/useWorkspace'
import { ThemeButtons } from './Themes'
import type { AppSettings } from './useSettings'

export function Header({
  children,
  tour,
  toggleTour,
  showRunner,
  workspaceName,
  popup,
  changes,
  historyBlocked,
  action,
  theme,
}: {
  children: React.ReactNode
  showRunner: boolean
  tour: boolean
  toggleTour: () => void
  workspaceName: string
  popup: Popup
  changes: WorkspaceState['changes']
  historyBlocked: boolean
  action: Action
  theme: AppSettings['theme']
}) {
  return (
    <header>
      <div className="headerActions">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'postie.svg'} />
          Postie
        </div>
        <div className="vr" />
        <button
          className="workspace"
          aria-label={'Switch workspace · ' + workspaceName}
          data-tip={workspaceName}
          {...popup('workspace')}
        >
          <FolderOpen size={16} />
          <span>{workspaceName}</span>
          <ChevronDown size={14} />
        </button>
        <ChangeButtons changes={changes} disabled={historyBlocked} />
        <button className="soft" {...popup('new')}>
          <Plus />
          New
        </button>
        <button
          data-tip="Import"
          aria-keyshortcuts={mod + '+I'}
          className="soft"
          onClick={() => action('import')}
        >
          <ArrowDownToLine />
          Import
        </button>
      </div>
      {children}
      <div className="headerActions">
        <button
          className="tourTrigger"
          data-tip=""
          aria-label="Guided tour"
          aria-expanded={tour}
          onClick={toggleTour}
        >
          <Compass size={16} /> <span>Tour</span>
        </button>
        {showRunner && (
          <button className="runner" data-tip="" aria-label="Runner" onClick={() => action('run')}>
            <Play size={15} />
          </button>
        )}
        <div className="vr" />
        <button
          data-tip="Help & documentation"
          aria-label="Help & documentation"
          aria-haspopup="dialog"
          aria-keyshortcuts="F1"
          onClick={() => action('help')}
        >
          <CircleHelp size={16} />
        </button>
        <ThemeButtons theme={theme} trigger={popup('themes')} />
        <button data-tip="" aria-label="Settings" aria-keyshortcuts={mod + '+,'} {...popup('settings')}>
          <Settings size={16} />
        </button>
      </div>
    </header>
  )
}
export function Footer({
  footer,
  requestVisible,
  navigation,
  tabs,
  settings,
  popup,
}: {
  footer: React.RefObject<HTMLElement | null>
  requestVisible: boolean
  navigation: WorkspaceState['navigation']
  tabs: WorkspaceState['tabs']
  settings: AppSettings
  popup: Popup
}) {
  const {
    sidebarMode,
    setSidebarMode,
    sidebar,
    section,
    collectionView,
    filteringCollections,
    changeCollectionView,
  } = navigation
  const collectionsVisible = sidebar && section === 'Collections'
  const { grouping, changeGrouping, tabBehavior } = tabs
  const { consoleOpen, showConsole, layout, manual, toggleLayout, appSize, setAppSize } = settings
  return (
    <footer ref={footer}>
      <SidebarButton mode={sidebarMode} change={setSidebarMode} />
      <SidebarControls
        tabs={sidebar ? tabBehavior : undefined}
        shareTabs={navigation.shareTabs}
        toggleSharedTabs={navigation.toggleSharedTabs}
        grouping={tabs.showCollections ? grouping : undefined}
        changeGrouping={changeGrouping}
        view={collectionsVisible ? collectionView : undefined}
        filtered={filteringCollections}
        change={changeCollectionView}
      />
      <div className="vr" />
      <FooterButton
        shortcut="console"
        label={consoleOpen ? 'Hide console' : 'Show console'}
        expanded={consoleOpen}
        active={consoleOpen}
        onClick={() => showConsole(!consoleOpen)}
      >
        <SquareTerminal size={16} />
      </FooterButton>
      <div className="spacer" />
      {requestVisible && (
        <>
          <SplitControls layout={layout} manual={manual} toggleLayout={toggleLayout} />
          <div className="vr" />
        </>
      )}
      <FooterButton
        shortcut="workspace"
        label={isDemo ? 'Browser demo' : 'Local only'}
        {...popup('local')}
      >
        <HardDrive size={16} className="localStatus" />
      </FooterButton>
      <div className="vr" />
      <FooterButton shortcut="shortcuts" label="Keyboard shortcuts" {...popup('shortcuts')}>
        <Keyboard size={16} />
      </FooterButton>
      <FooterButton shortcut="fonts" label="Fonts" active={settings.fonts.custom} {...popup('fonts')}>
        <Type size={16} />
      </FooterButton>
      <FooterButton
        shortcut="size"
        label={'App size · ' + appSize}
        active={appSize !== 'Medium'}
        onClick={() =>
          setAppSize(appSize === 'Medium' ? 'Large' : appSize === 'Large' ? 'Small' : 'Medium')
        }
      >
        <ALargeSmall size={17} />
      </FooterButton>
    </footer>
  )
}
