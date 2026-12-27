import { ArrowLeft, ChartNoAxesCombined, GitCompareArrows, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Info } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { elapsed } from './metrics'
import { resolveVersions, type ComparableRun, type HistoryRun } from './changes'
import { RunComparison } from './RunComparison'

const metrics = {
  average: 'Avg. response',
  p95: 'P95 response',
  failureRate: 'Failure rate',
  duration: 'Run duration',
}
type Metric = keyof typeof metrics
const date = (run: HistoryRun) => new Date(run.start).toLocaleString()
const format = (value: number | null, key: Metric) =>
  value === null
    ? '–'
    : key === 'failureRate'
      ? value + '%'
      : key === 'duration'
        ? elapsed(value)
        : value + ' ms'

type Props = {
  name: string
  requests: Info[]
  load: (clear: boolean) => Promise<HistoryRun[]>
  back: () => void
}

export function RunHistory({ name, requests, load, back }: Props) {
  const [runs, setRuns] = useState<HistoryRun[]>()
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [request, setRequest] = useState('')
  const [metric, setMetric] = useState<Metric>('average')
  const [comparing, setComparing] = useState(false)
  const [index, setIndex] = useState(0)
  async function refresh(clear: boolean) {
    setConfirm(false)
    setError('')
    try {
      setRuns(resolveVersions(await load(clear)))
    } catch (e) {
      setError(String(e))
    }
  }
  useEffect(() => {
    refresh(false)
  }, [])

  const comparable = runs?.filter((run): run is ComparableRun => !!run.tree) ?? []
  if (comparing && runs) {
    const selected = comparable.findIndex((run) => run === runs[index])
    const pair = Math.min(comparable.length - 2, Math.max(0, selected))
    return <RunComparison runs={comparable} index={pair} name={name} back={() => setComparing(false)} />
  }
  const data = (runs ?? []).map((run) => {
    const stats = request ? run.requests[request] : run.total
    const value = metric === 'duration' ? run.duration : (stats?.[metric] ?? null)
    return { run, stats, value }
  })
  const names = new Map(
    requests.map(({ node, parents }) => [node.id, [...parents, node].map((n) => n.name).join(' / ')]),
  )
  const ids = [...new Set(data.flatMap(({ run }) => Object.keys(run.requests)))]
  const max = metric === 'failureRate' ? 100 : Math.max(1, ...data.map((d) => d.value ?? 0))
  const x = (i: number) => (data.length === 1 ? 50 : 100 - (100 * i) / (data.length - 1))
  const y = (value: number) => 100 - (100 * value) / max
  const current = data[index]
  const delta =
    current?.value != null && data[index + 1]?.value != null
      ? current.value - data[index + 1].value!
      : null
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
              <strong>{format(current.value, metric)}</strong>
              {delta !== null && (
                <span className={delta > 0 ? 'DELETE' : delta < 0 ? 'GET' : ''}>
                  {delta > 0 ? '+' : ''}
                  {metric === 'failureRate' ? Number(delta.toFixed(1)) + ' pp' : delta + ' ms'} vs
                  previous
                </span>
              )}
              <small>
                {date(current.run)} · {current.run.state}
              </small>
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
            <Dropdown
              label="Trend metric"
              options={Object.entries(metrics).filter(([key]) => !request || key !== 'duration')}
              value={metric}
              change={(key) => setMetric(key as Metric)}
            />
          </div>
          <div className="trendPlot" role="group" aria-label={metrics[metric] + ' over time'}>
            {[0, 0.5, 1].map((step) => (
              <div className="trendGrid" key={step} style={{ bottom: step * 100 + '%' }}>
                <span>{format(max * step, metric)}</span>
              </div>
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path
                d={data
                  .map(({ value }, i) =>
                    value === null
                      ? ''
                      : (data[i - 1]?.value == null ? 'M' : 'L') + x(i) + ' ' + y(value),
                  )
                  .join(' ')}
                vectorEffect="non-scaling-stroke"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
              />
            </svg>
            {data.map(
              ({ value, run }, i) =>
                value !== null && (
                  <button
                    key={i}
                    style={{ left: x(i) + '%', top: y(value) + '%' }}
                    aria-pressed={index === i}
                    aria-label={date(run) + ' · ' + format(value, metric)}
                    data-tip=""
                    onClick={() => setIndex(i)}
                    onFocus={() => setIndex(i)}
                  />
                ),
            )}
            {data.every((d) => d.value === null) && (
              <span className="trendMissing">No measurements</span>
            )}
          </div>
          <div className="trendLegend">
            <span>{data.length > 1 ? 'Oldest' : 'First run'}</span>
            <span>
              {metrics[metric]} · {data.length} of 100 local runs
            </span>
            <span>{data.length > 1 && 'Latest'}</span>
          </div>
          <div className="historyTable scroll">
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
                  <th>Failed</th>
                  <th>Passed tests</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {data.map(({ run, stats }, i) => (
                  <tr key={i} aria-selected={index === i} onClick={() => setIndex(i)}>
                    <td>
                      <button onClick={() => setIndex(i)}>{date(run)}</button>
                    </td>
                    <td className="versionCell">
                      {!run.tree ? (
                        'No snapshot'
                      ) : !runs?.[i + 1]?.tree ? (
                        'Baseline'
                      ) : (
                        <button
                          className={run.version === runs[i + 1].version ? '' : 'versionChanged'}
                          data-tip="Compare the collection with the previous run"
                          onClick={() => setComparing(true)}
                        >
                          {run.version === runs[i + 1].version ? 'Unchanged' : 'Changed'}
                        </button>
                      )}
                    </td>
                    <td className={run.state === 'Complete' ? 'GET' : 'DELETE'}>{run.state}</td>
                    <td>{run.iterations}</td>
                    <td>{stats?.count ?? '–'}</td>
                    <td>{format(stats?.average ?? null, 'average')}</td>
                    <td>{format(stats?.p95 ?? null, 'p95')}</td>
                    <td>{stats?.failures ?? '–'}</td>
                    <td>{stats?.tests ? stats.passed + ' / ' + stats.tests : '–'}</td>
                    <td>{elapsed(run.duration)}</td>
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
