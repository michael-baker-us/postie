import {
  ALargeSmall,
  ArrowDownToLine,
  ChevronDown,
  Compass,
  FolderOpen,
  HardDrive,
  Keyboard,
  Play,
  Plus,
  Search,
  Settings,
  SquareTerminal,
} from 'lucide-react'
import { SplitControls } from '../editor/SplitControls'
import { isDemo } from '../api'
import type { Action } from '../model'
import { cmd, mod } from '../ui/ControlTooltip'
import type { Popup } from '../ui/Popover'
import { ChangeButtons } from '../workspace/changeHistory'
import { FooterButton, SidebarButton, SidebarControls } from '../workspace/SidebarControls'
import type { WorkspaceState } from '../workspace/useWorkspace'
import { ThemeButtons } from './Themes'
import type { AppSettings } from './useSettings'

export function Header({
  tour,
  toggleTour,
  workspaceName,
  popup,
  changes,
  historyBlocked,
  action,
  theme,
}: {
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
      <div className="spacer" />
      <button className="search" {...popup('search')}>
        <Search />
        Search Postie
        <div className="spacer" />
        <kbd>{cmd} K</kbd>
      </button>
      <div className="spacer" />
      <button
        className="tourTrigger"
        data-tip=""
        aria-label="Guided tour"
        aria-expanded={tour}
        onClick={toggleTour}
      >
        <Compass size={16} /> <span>Tour</span>
      </button>
      <button className="runner" onClick={() => action('run')}>
        <Play size={15} />
        Runner
      </button>
      <div className="vr" />
      <ThemeButtons theme={theme} trigger={popup('themes')} />
      <button data-tip="" aria-label="Settings" aria-keyshortcuts={mod + '+,'} {...popup('settings')}>
        <Settings size={16} />
      </button>
    </header>
  )
}
export function Footer({
  footer,
  navigation,
  tabs,
  settings,
  popup,
}: {
  footer: React.RefObject<HTMLElement | null>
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
  const { grouping, changeGrouping, tabBehavior } = tabs
  const { consoleOpen, showConsole, layout, manual, toggleLayout, appSize, setAppSize } = settings
  return (
    <footer ref={footer}>
      <SidebarButton mode={sidebarMode} change={setSidebarMode} />
      <SidebarControls
        tabs={sidebar ? tabBehavior : undefined}
        grouping={grouping}
        changeGrouping={changeGrouping}
        view={sidebar && section === 'Collections' ? collectionView : undefined}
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
      <SplitControls layout={layout} manual={manual} toggleLayout={toggleLayout} />
      <div className="vr" />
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
