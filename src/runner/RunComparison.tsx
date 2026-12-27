import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Columns2,
  GitCompareArrows,
  Rows2,
} from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Dropdown } from '../ui/Dropdown'
import { changes, type Change, type ComparableRun } from './changes'
import type { SourceReader } from './comparisonText'
import { ItemDiff } from './ItemDiff'

type Props = {
  runs: ComparableRun[]
  name: string
  index: number
  readSources: SourceReader
  back: () => void
}

function average(run: ComparableRun, id: string) {
  const stats = run.requests[id]
  if (!stats) return 'Not sent'
  return stats.average === null ? '–' : stats.average + ' ms'
}

function status(change: Change) {
  return !change.before ? 'Added' : !change.after ? 'Removed' : 'Modified'
}

export default function RunComparison({ runs, name, index, readSources, back }: Props) {
  const [from, setFrom] = useState(index + 1)
  const [to, setTo] = useState(index)
  const [selection, select] = useState(0)
  const [layout, setLayout] = useState<boolean>()
  const [compact, setCompact] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLButtonElement>(null)
  const split = layout ?? !compact
  const previous = runs[from]
  const current = runs[to]
  const diff = useMemo(() => changes(previous.tree, current.tree), [previous, current])
  const change = diff[selection]
  const options: [string, string][] = runs.map((run, i) => [
    String(i),
    '#' + run.number + ' · ' + new Date(run.start).toLocaleString(),
  ])
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 800))
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [change])

  return (
    <div className="runHistory runComparison" ref={host}>
      <div className="profileBar">
        <button onClick={back}>
          <ArrowLeft size={16} /> Run history
        </button>
        <strong>Collection changes · {name}</strong>
        <span className="spacer" />
        <div className="segmented" role="group" aria-label="Diff layout">
          {[true, false].map((side) => (
            <button
              key={String(side)}
              aria-pressed={split === side}
              className={split === side ? 'chosen' : ''}
              onClick={() => setLayout(side)}
            >
              {side ? <Columns2 size={14} /> : <Rows2 size={14} />}
              {side ? 'Side by side' : 'Unified'}
            </button>
          ))}
        </div>
      </div>
      <div className="profileBar comparisonRange">
        From
        <Dropdown
          label="Compare from"
          value={String(from)}
          options={options.filter(([i]) => Number(i) > to)}
          change={(v) => {
            setFrom(Number(v))
            select(0)
          }}
        />
        <ArrowRight size={16} /> To
        <Dropdown
          label="Compare to"
          value={String(to)}
          options={options.filter(([i]) => Number(i) < from)}
          change={(v) => {
            setTo(Number(v))
            select(0)
          }}
        />
      </div>
      <div className="diffSummary">
        <GitCompareArrows size={16} /> Entire collection
        <span className="GET">{diff.filter((d) => !d.before).length} added</span>
        <span>{diff.filter((d) => d.before && d.after).length} modified</span>
        <span className="DELETE">{diff.filter((d) => !d.after).length} removed</span>
        {change && (
          <div className="changeNav">
            {selection + 1} of {diff.length}
            <button
              data-tip=""
              aria-label="Previous changed item"
              disabled={!selection}
              onClick={() => select(selection - 1)}
            >
              <ChevronUp size={15} />
            </button>
            <button
              data-tip=""
              aria-label="Next changed item"
              disabled={selection === diff.length - 1}
              onClick={() => select(selection + 1)}
            >
              <ChevronDown size={15} />
            </button>
          </div>
        )}
      </div>
      {!change ? (
        <div className="empty">No collection changes between these runs.</div>
      ) : (
        <div className="comparisonBody">
          <div className="scroll diffList" role="group" aria-label="Changed items">
            {diff.map((row, i) => {
              const { id, kind, name } = row.item
              const label = status(row)
              return (
                <button
                  className="diffItem"
                  key={id}
                  ref={row === change ? active : undefined}
                  aria-pressed={row === change}
                  onClick={() => select(i)}
                  data-tip={row.after ?? row.before}
                >
                  <span>
                    <b data-status={label}>{label}</b>
                    {name}
                  </span>
                  <small>
                    {row.before && row.after ? row.fields.join(' · ') : row.item.method || kind}
                  </small>
                  {kind === 'Request' && (
                    <small>
                      {!previous.requests[id] && !current.requests[id]
                        ? 'Not sent in either run'
                        : 'Avg. response ' + average(previous, id) + ' → ' + average(current, id)}
                    </small>
                  )}
                </button>
              )
            })}
          </div>
          <ItemDiff
            key={JSON.stringify([from, to, change.item.id])}
            change={change}
            previous={previous}
            current={current}
            split={split}
            readSources={readSources}
          />
        </div>
      )}
    </div>
  )
}
