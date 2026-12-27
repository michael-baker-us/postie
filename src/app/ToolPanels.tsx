import { lazy, memo, Suspense, useEffect, useState, type ReactNode } from 'react'
import type { Config } from '../model'
import type { Requests } from '../editor/useRequests'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'

const Runner = lazy(() => import('../runner/Runner'))
const SpecViewer = lazy(() => import('../specs/SpecViewer'))

// Restore the tab bar immediately, but load a saved document only when visited.
// Keep visited panes mounted so files, filters, results and active runs survive switching.
const Pane = memo(
  function Pane({ active, label, children }: { active: boolean; label: string; children: ReactNode }) {
    const [visited, setVisited] = useState(active)
    useEffect(() => {
      if (active) setVisited(true)
    }, [active])
    if (!active && !visited) return null
    return (
      <section className="runnerPane" aria-label={label} hidden={!active}>
        <Suspense fallback={<div className="empty">Loading {label}…</div>}>{children}</Suspense>
      </section>
    )
  },
  (prev, next) => !prev.active && !next.active,
)

export function ToolPanels({
  workspace,
  actions,
  requests,
  config,
}: {
  workspace: WorkspaceState
  actions: WorkspaceActions
  requests: Requests
  config: Config
}) {
  const { ws, env, drafts, tabs, folders } = workspace
  const { runner, specs, action } = actions
  return (
    <>
      {runner.panels.map((tab) => {
        const library = runner.forTab(tab)
        return (
          <Pane key={tab.id} label="Collection Runner" active={tab.id === tabs.active}>
            {tab.profileId && !library.current ? (
              <div className="empty">
                {library.error ||
                  (library.loading
                    ? 'Loading configuration…'
                    : 'This configuration is no longer available.')}
              </div>
            ) : (
              <Runner
                key={library.session}
                library={library}
                group={tab.groupId ? folders.find(({ node }) => node.id === tab.groupId) : undefined}
                ws={ws}
                env={env}
                drafts={drafts}
                config={config}
                execute={requests.execute}
                busy={requests.busy || (runner.running && !library.running)}
              />
            )}
          </Pane>
        )
      })}
      {specs.panels.map((tab) => (
        <Pane key={tab.id} label="API specifications" active={tab.id === tabs.active}>
          <SpecViewer
            specs={specs.forTab(tab)}
            action={action}
            hasCollections={!!ws.collections.length}
          />
        </Pane>
      ))}
    </>
  )
}
