import { TabIndicator } from '../tabs/TabIndicator'
import { ChartNoAxesCombined, ListChecks } from 'lucide-react'
import { useMemo } from 'react'
import { flatten, type Entry } from '../model'
import type { RunnerState } from './useRunner'
import type { Profile } from './profiles'

export function RunnerSidebar({
  runner,
  collections,
  query,
  pinned,
  previews,
}: {
  runner: RunnerState
  collections: Entry[]
  query: string
  pinned: ReadonlySet<string>
  previews: ReadonlySet<string>
}) {
  const { profiles, loading, browse } = runner
  const current = runner.visible ? runner.current : undefined
  const scopes = useMemo(() => {
    const paths = new Map<string, string>()
    for (const { node, parents } of flatten(collections)) {
      if (node.item) paths.set(node.id, [...parents, node].map((item) => item.name).join(' / '))
    }
    return paths
  }, [collections])
  if (loading) return <p>Loading configurations…</p>
  if (runner.error) return <p>Could not load saved configurations.</p>
  if (!profiles.length)
    return (
      <div className="runnerEmpty">
        <ListChecks size={24} />
        <strong>No saved configurations</strong>
        <span>Choose New configuration above, then save your setup to reuse it here.</span>
      </div>
    )

  const scope = (p: Profile) =>
    scopes.get(p.folderId || p.collectionId) ?? 'Missing collection or folder'
  const matches = profiles.filter((p) => (p.name + ' ' + scope(p)).toLowerCase().includes(query))
  if (!matches.length) return <p>No matching configurations</p>
  return (
    <div role="group" aria-label="Saved run configurations">
      {matches.map((profile) => {
        const tab = runner.panels.find((t) => t.profileId === profile.id)
        return (
          <div
            key={profile.id}
            className={'profileRow' + (current?.id === profile.id ? ' selected' : '')}
          >
            <button
              aria-current={current?.id === profile.id || undefined}
              aria-label={profile.name}
              aria-description={scope(profile)}
              onClick={(event) => browse(profile, { preview: event.detail < 2 })}
            >
              <ListChecks size={16} />
              <span className={tab && previews.has(tab.id) ? 'previewName' : undefined}>
                {profile.name}
                <small>{scope(profile)}</small>
              </span>
            </button>
            {tab && (
              <TabIndicator
                name={tab.name}
                pinned={pinned.has(tab.id)}
                preview={previews.has(tab.id)}
                changes={runner.views[tab.id]?.dirty ? 'Unsaved changes' : undefined}
                open={() => browse(profile)}
              />
            )}
            <button
              disabled={!!tab && runner.isLocked(tab.id)}
              aria-label={'Run history for ' + profile.name}
              data-tip=""
              onClick={(event) => browse(profile, { history: true, preview: event.detail < 2 })}
            >
              <ChartNoAxesCombined size={15} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
