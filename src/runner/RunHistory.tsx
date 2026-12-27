import { ArrowLeft, ChartNoAxesCombined, GitCompareArrows, Trash2 } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { Info } from '../model'
import { Dropdown, folderOption } from '../ui/Dropdown'
import type { SourceReader } from './comparisonText'
import { RunTrends } from './RunTrends'
import { format, historyRows, type Metric } from './trends'
import { resolveVersions, type HistoryRun } from './changes'

const RunComparison = lazy(() => import('./RunComparison'))

type Props = {
  initialStart?: number
  name: string
  requests: Info[]
  readSources: SourceReader
  load: (clear: boolean) => Promise<HistoryRun[]>
  back: () => void
}

export function RunHistory({ initialStart, name, requests, load, readSources, back }: Props) {
  const [runs, setRuns] = useState<HistoryRun[]>()
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [request, setRequest] = useState('')
  const [metric, setMetric] = useState<Metric>('average')
  const [comparing, setComparing] = useState(false)
  const [index, setIndex] = useState(0)
  const [limit, setLimit] = useState(100)
  const table = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = table.current?.querySelector('tr[aria-selected="true"]')
    row?.scrollIntoView({ block: 'nearest' })
  }, [index, comparing])
  async function refresh(clear: boolean) {
    setConfirm(false)
    setError('')
    try {
      const records = resolveVersions(await load(clear))
      if (initialStart != null)
        setIndex(
          Math.max(
            0,
            records.findIndex((r) => r.start === initialStart),
          ),
        )
      setRuns(records)
    } catch (e) {
      setError(String(e))
    }
  }
  useEffect(() => {
    refresh(false)
  }, [])

  const comparable =
    runs?.flatMap((run, i) => (run.tree ? [{ ...run, tree: run.tree, number: runs.length - i }] : [])) ??
    []
  if (comparing && runs) {
    const selected = comparable.findIndex((run) => run.number === runs.length - index)
    const pair = Math.min(comparable.length - 2, Math.max(0, selected))
    return (
      <Suspense fallback={<div className="empty">Loading comparison…</div>}>
        <RunComparison
          readSources={readSources}
          runs={comparable}
          index={pair}
          name={name}
          back={() => setComparing(false)}
        />
      </Suspense>
    )
  }
  const data = historyRows(runs ?? [], request)
  const visible = data.slice(0, limit)
  const names = new Map(requests.map(folderOption))
  const ids = [...new Set(data.flatMap(({ run }) => Object.keys(run.requests)))]
  const current = data[index]
  return (
    <div className="runHistory">
      <div className="profileBar">
        <button onClick={back}>
          <ArrowLeft size={16} /> Back
        </button>
        <strong>Run history · {name}</strong>
        <span className="spacer" />
        {!confirm && runs?.[index]?.tree && comparable.length > 1 && (
          <button className="soft" onClick={() => setComparing(true)}>
            <GitCompareArrows size={15} /> Compare runs
          </button>
        )}
        {confirm ? (
          <>
            <span>Clear all recorded runs?</span>
            <button onClick={() => setConfirm(false)}>Cancel</button>
            <button className="DELETE soft" onClick={() => refresh(true)}>
              Clear all
            </button>
          </>
        ) : (
          !!data.length && (
            <button onClick={() => setConfirm(true)}>
              <Trash2 size={15} /> Clear history
            </button>
          )
        )}
      </div>
      {error && (
        <p role="alert" className="fieldError">
          {error}
        </p>
      )}
      {!data.length ? (
        <div className="empty">
          <ChartNoAxesCombined size={32} />
          {error
            ? 'Run history unavailable.'
            : runs
              ? 'No runs recorded. Turn on Record history and run this configuration.'
              : 'Loading history…'}
        </div>
      ) : (
        <>
          <div className="trendHeader">
            <div>
              <b>Run #{current.number}</b>
              <span className={'trendStatus ' + (current.run.state === 'Complete' ? 'GET' : 'DELETE')}>
                {current.run.state}
              </span>
              <time>{current.date}</time>
            </div>
            <Dropdown
              label="History request"
              options={[
                ['', 'All requests'],
                ...ids.map((id): [string, string] => [id, names.get(id) ?? 'Removed request · ' + id]),
              ]}
              value={request}
              change={(id) => {
                setRequest(id)
                if (id && metric === 'duration') setMetric('average')
              }}
            />
            {data.length > 10 && (
              <Dropdown
                label="History range"
                options={[
                  ['100', 'All ' + data.length + ' runs'],
                  ...[10, 25]
                    .filter((n) => n < data.length)
                    .map((n): [string, string] => [String(n), 'Last ' + n + ' runs']),
                ]}
                value={String(limit)}
                change={(value) => {
                  setLimit(Number(value))
                  if (index >= Number(value)) setIndex(0)
                }}
              />
            )}
          </div>
          <RunTrends
            rows={visible}
            index={index}
            select={setIndex}
            metric={metric}
            change={setMetric}
            scoped={!!request}
          />
          <div ref={table} className="historyTable scroll" data-metric={metric}>
            <table>
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Collection</th>
                  <th>Status</th>
                  <th>Iterations</th>
                  <th>Requests</th>
                  <th>Avg.</th>
                  <th>P95</th>
                  <th>{metric === 'failureRate' ? 'Failure rate' : 'Failed'}</th>
                  <th>Passed tests</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ run, stats, date, number, changed }, i) => (
                  <tr key={number} aria-selected={index === i} onClick={() => setIndex(i)}>
                    <td>
                      <button onClick={() => setIndex(i)}>
                        <span>#{number}</span>
                        {date}
                      </button>
                    </td>
                    <td className="versionCell">
                      {!run.tree ? (
                        'No snapshot'
                      ) : !runs?.[i + 1]?.tree ? (
                        'Baseline'
                      ) : (
                        <button
                          className={changed ? 'versionChanged' : ''}
                          data-tip="Compare the collection with the previous run"
                          onClick={() => setComparing(true)}
                        >
                          {changed ? 'Changed' : 'Unchanged'}
                        </button>
                      )}
                    </td>
                    <td className={run.state === 'Complete' ? 'GET' : 'DELETE'}>{run.state}</td>
                    <td>{run.iterations}</td>
                    <td>{stats?.count ?? '–'}</td>
                    <td>{format(stats?.average ?? null, 'average')}</td>
                    <td>{format(stats?.p95 ?? null, 'p95')}</td>
                    <td>
                      {metric === 'failureRate'
                        ? format(stats?.failureRate ?? null, 'failureRate')
                        : (stats?.failures ?? '–')}
                    </td>
                    <td>{stats?.tests ? stats.passed + ' / ' + stats.tests : '–'}</td>
                    <td>{format(run.duration, 'duration')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
