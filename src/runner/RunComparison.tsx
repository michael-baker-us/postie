import { ArrowLeft, ArrowRight, GitCompareArrows } from 'lucide-react'
import { useState } from 'react'
import { Dropdown } from '../ui/Dropdown'
import { changes, type ComparableRun } from './changes'

type Props = {
  runs: ComparableRun[]
  name: string
  index: number
  back: () => void
}

function average(run: ComparableRun, id: string) {
  const stats = run.requests[id]
  if (!stats) return 'Not sent'
  return stats.average === null ? '–' : stats.average + ' ms'
}

export function RunComparison({ runs, name, index, back }: Props) {
  const [from, setFrom] = useState(index + 1)
  const [to, setTo] = useState(index)
  const previous = runs[from]
  const current = runs[to]
  const diff = changes(previous.tree, current.tree)
  const options: [string, string][] = runs.map((run, i) => [
    String(i),
    '#' + (runs.length - i) + ' · ' + new Date(run.start).toLocaleString(),
  ])
  return (
    <div className="runHistory">
      <div className="profileBar">
        <button onClick={back}>
          <ArrowLeft size={16} /> Run history
        </button>
        <strong>Collection changes · {name}</strong>
      </div>
      <div className="profileBar comparisonRange">
        From
        <Dropdown
          label="Compare from"
          value={String(from)}
          options={options.filter(([i]) => Number(i) > to)}
          change={(v) => setFrom(Number(v))}
        />
        <ArrowRight size={16} /> To
        <Dropdown
          label="Compare to"
          value={String(to)}
          options={options.filter(([i]) => Number(i) < from)}
          change={(v) => setTo(Number(v))}
        />
      </div>
      <div className="diffSummary">
        <GitCompareArrows size={16} /> Entire collection
        <span className="GET">{diff.filter((d) => !d.before).length} added</span>
        <span>{diff.filter((d) => d.before && d.after).length} modified</span>
        <span className="DELETE">{diff.filter((d) => !d.after).length} removed</span>
      </div>
      {!diff.length ? (
        <div className="empty">No collection changes between these runs.</div>
      ) : (
        <div className="scroll diffList">
          {diff.map(({ item: { id, kind }, before, after, fields }) => (
            <div key={id} className="diffItem">
              {before && before !== after && <div className="diffOld">− {before}</div>}
              {after && (
                <div className={before !== after ? 'diffNew' : ''}>
                  {before !== after && '+ '}
                  {after}
                </div>
              )}
              <div className="diffFields">
                {fields.map((field) => (
                  <span key={field}>{field}</span>
                ))}
                {kind === 'Request' && (
                  <small>
                    {!previous.requests[id] && !current.requests[id] ? (
                      'Not sent in either run'
                    ) : (
                      <>
                        Avg. response &nbsp;{average(previous, id)} → {average(current, id)}
                      </>
                    )}
                  </small>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="diffNote">
        Field values are hidden. Environment values and runner settings are outside this comparison.
      </div>
    </div>
  )
}
