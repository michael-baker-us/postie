import { Plus } from 'lucide-react'
import type { Action } from '../model'
import type { SidebarState } from './useSidebar'

export function EmptySection({
  navigation,
  hasHistory,
  action,
  startRun,
}: {
  navigation: SidebarState
  hasHistory: boolean
  action: Action
  startRun: () => void
}) {
  const { section, sidebar, setSidebarMode, setSection } = navigation
  if (section === 'Collections')
    return (
      <div className="empty">
        <img width={52} alt="" src={import.meta.env.BASE_URL + 'postie.svg'} />
        <h2>Postie</h2>
        <button className="solid" onClick={() => action('scratch')}>
          <Plus /> New request
        </button>
        <button onClick={() => action('import')}>Import collection</button>
      </div>
    )

  const message = {
    Runner: 'Open a saved configuration or start a new run.',
    Specs: 'Select an API specification to explore its endpoints.',
    Environments: 'Select an environment to edit its variables.',
    History: hasHistory ? 'Select a recent request to open a copy.' : 'Sent requests will appear here.',
  }
  return (
    <div className="empty">
      <h2>{section}</h2>
      <p>{message[section]}</p>
      {!sidebar && (
        <button className="soft" onClick={() => setSidebarMode('full')}>
          Show {section}
        </button>
      )}
      {section === 'Runner' && (
        <button className="solid" onClick={startRun}>
          Start a new run
        </button>
      )}
      {section === 'Specs' && (
        <button className="solid" onClick={() => action('specImport')}>
          Import a spec
        </button>
      )}
      {section === 'Environments' && (
        <button className="solid" onClick={() => action('environment')}>
          Create an environment
        </button>
      )}
      {section === 'History' && !hasHistory && (
        <button className="soft" onClick={() => setSection('Collections')}>
          Browse collections
        </button>
      )}
    </div>
  )
}
