import { TabIndicator } from '../tabs/TabIndicator'
import { FileCode2 } from 'lucide-react'
import type { SpecsState } from './useSpecs'

export function SpecSidebar({
  specs,
  query,
  pinned,
}: {
  specs: SpecsState
  query: string
  pinned: ReadonlySet<string>
}) {
  if (specs.loading) return <p>Loading specs…</p>
  if (specs.error) return <p role="alert">{specs.error}</p>
  const current = specs.visible ? specs.current : undefined
  const files = specs.files.filter(({ title, version, file }) =>
    [title, version, file].join(' ').toLowerCase().includes(query),
  )
  if (!files.length) return <p>{query ? 'No matching specs' : 'No specs in this workspace.'}</p>
  return files.map((f) => {
    const tab = specs.panels.find((t) => t.file === f.file)
    return (
      <div key={f.file} className={'profileRow' + (f === current ? ' selected' : '')}>
        <button
          aria-current={f === current || undefined}
          data-tip={f.file}
          onClick={() => specs.browse(f.file)}
        >
          <FileCode2 size={16} />
          <span>
            {f.title}
            <small>{f.error ? 'Invalid file' : [f.version, f.file].filter(Boolean).join(' · ')}</small>
          </span>
        </button>
        {tab && (
          <TabIndicator name={tab.name} pinned={pinned.has(tab.id)} open={() => specs.browse(f.file)} />
        )}
      </div>
    )
  })
}
