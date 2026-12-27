import { useId, useState } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { format, metrics, series, type Metric, type TrendRow } from './trends'

type Props = {
  rows: TrendRow[]
  index: number
  select: (index: number) => void
  metric: Metric
  change: (key: Metric) => void
  scoped: boolean
}

function Difference({
  value,
  previous,
  metric,
}: {
  value: number | null
  previous: number | null | undefined
  metric: Metric
}) {
  if (value === null || previous == null)
    return <small>{value === null ? 'No data' : 'No prior value'}</small>
  const delta = value - previous
  if (!delta) return <small>No change</small>
  const Arrow = delta > 0 ? ArrowUpRight : ArrowDownRight
  const label =
    metric === 'failureRate'
      ? Number(Math.abs(delta).toFixed(1)) + ' pp'
      : format(Math.abs(delta), metric)
  return (
    <small className={delta > 0 ? 'DELETE' : 'GET'}>
      <Arrow aria-hidden="true" size={14} />
      {label} vs prev.
    </small>
  )
}

function Trace({ data, mini = false }: { data: ReturnType<typeof series>; mini?: boolean }) {
  const id = useId()
  return (
    <svg className="trendTrace" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity={mini ? 0.19 : 0.23} />
          <stop offset="1" stopColor="currentColor" stopOpacity={0.015} />
        </linearGradient>
      </defs>
      <path d={data.area} fill={'url(#' + id + ')'} />
      <path
        d={data.line}
        fill="none"
        stroke="currentColor"
        strokeWidth={mini ? 1.5 : 2.25}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function RunTrends({ rows, index, select, metric, change, scoped }: Props) {
  const id = useId()
  const keys = (Object.keys(metrics) as Metric[]).filter((key) => !scoped || key !== 'duration')
  return (
    <div className="runTrends" data-metric={metric}>
      <div className="trendCards" role="group" aria-label="Trend metric">
        {keys.map((key) => {
          const value = rows[index][key]
          const trend = series(rows, key)
          return (
            <button
              key={key}
              data-metric={key}
              aria-pressed={key === metric}
              aria-label={metrics[key]}
              aria-describedby={id + key}
              onClick={() => change(key)}
            >
              {metrics[key]}
              <strong id={id + key}>{format(value, key)}</strong>
              {rows.length > 1 && (
                <Difference value={value} previous={rows[index + 1]?.[key]} metric={key} />
              )}
              {rows.length > 1 && trend.line.includes('L') && <Trace data={trend} mini />}
            </button>
          )
        })}
      </div>
      <TrendPlot rows={rows} index={index} select={select} metric={metric} />
    </div>
  )
}

function TrendPlot({
  rows,
  index,
  select,
  metric,
}: Pick<Props, 'rows' | 'index' | 'metric' | 'select'>) {
  const [hover, setHover] = useState<number>()
  const data = series(rows, metric)
  const { x, y, median } = data
  const n = rows.length
  const step = 100 / Math.max(1, n - 1)
  const labels = n <= 12 ? n - 1 : 6
  const preview = hover === undefined ? undefined : rows[hover]
  const anchor = x(hover ?? index)
  const hasChanges = rows.some((row) => row.changed)
  const hasProblems = rows.some((row) => row.run.state !== 'Complete')
  return (
    <>
      <div
        className="trendPlot"
        data-dense={n > 40}
        role="group"
        aria-label={metrics[metric] + ' over time'}
        onPointerLeave={() => setHover(undefined)}
      >
        {median !== null && (
          <>
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="trendGrid" key={i} style={{ bottom: i * 25 + '%' }}>
                <span>{format((data.max * i) / 4, metric)}</span>
              </div>
            ))}
            <Trace data={data} />
            {n > 1 && <div className="trendMedian" style={{ top: y(median) + '%' }} />}
          </>
        )}
        {rows.map((row, i) => {
          const value = row[metric]
          // Extend the two outer hit targets beyond the grid, so even the
          // endpoints of a dense series have room for the pointer.
          const left = n > 1 && i === n - 1 ? '-10px' : x(i) - step / 2 + '%'
          const right = n > 1 && i === 0 ? '-10px' : 100 - x(i) - step / 2 + '%'
          const guide = n === 1 ? '50%' : i === 0 ? 'calc(100% - 10px)' : i === n - 1 ? '10px' : '50%'
          const active = index === i
          return (
            <button
              key={row.number}
              type="button"
              aria-pressed={active}
              aria-label={
                'Run #' +
                row.number +
                ' · ' +
                row.date +
                ' · ' +
                row.run.state +
                ' · ' +
                format(value, metric) +
                (row.changed ? ' · Collection changed' : '')
              }
              style={{ left, right }}
              tabIndex={active ? 0 : -1}
              data-problem={row.run.state !== 'Complete'}
              data-preview={hover === i}
              onPointerEnter={() => setHover(i)}
              onClick={() => select(i)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                  e.preventDefault()
                  const next = Math.max(0, Math.min(n - 1, i + (e.key === 'ArrowLeft' ? 1 : -1)))
                  select(next)
                  setHover(undefined)
                  e.currentTarget.parentElement!.querySelectorAll('button')[next].focus()
                }
              }}
            >
              <span className="trendGuide" style={{ left: guide }}>
                {row.changed && <span className="trendChange" />}
                {value === null && row.run.state !== 'Complete' && <span className="trendProblem" />}
                {value !== null && <span className="trendPoint" style={{ top: y(value) + '%' }} />}
              </span>
            </button>
          )
        })}
        {median === null && <span className="trendMissing">No measurements</span>}
        {Array.from({ length: labels + 1 }, (_, i) => {
          const at = labels ? Math.round((i * (n - 1)) / labels) : 0
          return (
            <span className="trendTick" key={at} style={{ left: x(at) + '%' }}>
              #{rows[at].number}
            </span>
          )
        })}
        {preview && (
          <div
            className="trendTooltip"
            role="tooltip"
            style={{
              left: anchor + '%',
              transform: anchor > 50 ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)',
            }}
          >
            <b>
              Run #{preview.number}
              <span>{preview.run.state}</span>
            </b>
            <time>{preview.date}</time>
            <div>
              {metrics[metric]}
              <b>{format(preview[metric], metric)}</b>
            </div>
            <div>
              Failed requests
              <b>{preview.stats ? preview.stats.failures + ' / ' + preview.stats.count : '–'}</b>
            </div>
            {preview.changed && <div className="trendVersion">Collection changed</div>}
          </div>
        )}
      </div>
      <div className="trendLegend">
        {n === 1 && <span>First run recorded. Record another run to see the trend.</span>}
        {n > 1 && median !== null && (
          <>
            <span>
              Min <b>{format(data.low, metric)}</b>
            </span>
            <span>
              <span className="trendMedian" />
              Median <b>{format(median, metric)}</b>
            </span>
            <span>
              Max <b>{format(data.high, metric)}</b>
            </span>
          </>
        )}
        <span className="spacer" />
        {hasProblems && (
          <span>
            <span className="trendProblem" />
            Failed or interrupted
          </span>
        )}
        {hasChanges && (
          <span>
            <span className="trendChange" />
            Collection changed
          </span>
        )}
      </div>
    </>
  )
}
