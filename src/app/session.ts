import type { Destination } from '../search/query'
import type { Entry, RecordLine, Result, Row, Workspace } from '../model'
import type { ToolTabs } from '../tabs/toolTabs'
import type { TabState } from '../tabs/tabGroups'
import type { ChangeStacks } from '../workspace/changeHistory'

// Keep drafts, authentication state and responses in this browser tab only.
export type Session = {
  ws: Workspace
  drafts: Record<string, Entry>
  unsaved: ReadonlySet<string>
  tabs: TabState
  tools: ToolTabs
  active: string
  historyEntries: Record<string, Entry>
  activeHistory: string
  variables: Map<string, Row[]>
  cookies: unknown
  history: RecordLine[]
  results: Record<string, Result & { snapshot?: Entry }>
  stacks: ChangeStacks
}

export type AppProps = {
  initial: Workspace
  session?: Session
  sessions: ReadonlyMap<string, Session>
  destination?: Destination
  switchTo: (workspace: Workspace, current: Session, destination?: Destination) => void
  inactiveDrafts: boolean
}
