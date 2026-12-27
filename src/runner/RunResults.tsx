import {
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileChartColumn,
  RotateCw,
  Square,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Info, Result } from '../model'
import { RunInspector } from './RunInspector'
import { outcome, elapsed, mean } from './metrics'

const pageSize = 100

export function RunResults({
  name,
  environment,
  iterations,
  paths,
  results,
  status,
  duration,
  controller,
  history,
  recordMessage,
  viewReport,
  reportError,
  configure,
  rerun,
  canRerun,
}: {
  name: string
  environment: string
  iterations: number
  paths: Info[]
  results: Result[]
  status: string
  duration: number
  controller?: AbortController
  history?: () => void
  recordMessage: string
  viewReport?: () => void
  reportError: string
  configure: () => void
  rerun: () => void
  canRerun: boolean
}) {
  const [filter, setFilter] = useState('All')
  const [selected, setSelected] = useState(0)
  const [tab, setTab] = useState('Response')
  const folders = useMemo(
    () => new Map(paths.map(({ node, parents }) => [node.id, parents.map((p) => p.name).join(' / ')])),
    [paths],
  )
  const tests = results.flatMap((r) => r.tests)
  const passed = tests.filter((t) => t.passed && !t.skipped).length
  const skipped = tests.filter((t) => t.skipped).length
  const average = mean(
    results
      .filter((r) => !r.skipped)
      .map((r) => r.ms)
      .filter(Number.isFinite),
  )
  const rows = results.map((r, index) => ({ r, index, state: outcome(r) }))
  const visible = rows.filter(
    ({ r, state }) =>
      filter === 'All' || state === filter || (filter === 'Console log' && r.logs.length),
  )
  // Keep totals and filters global. Derive the page from the selection so a
  // link from a filtered log also opens the right page of the full run.
  const position = Math.max(
    0,
    visible.findIndex((row) => row.index === selected),
  )
  const active = visible[position]
  const start = Math.floor(position / pageSize) * pageSize
  const page = visible.slice(start, start + pageSize)
  const last = Math.floor((visible.length - 1) / pageSize) * pageSize
  const errors = rows.filter((row) => row.state === 'Errors').length
  return (
    <div className="runResults">
      <div className="runStatus">
        <strong>{name}</strong>
        <span role="status">{status}</span>
        {recordMessage && (
          <small className={recordMessage === 'Recorded' ? 'GET' : 'fieldError'}>{recordMessage}</small>
        )}
        <div className="spacer" />
        {controller ? (
          <button className="soft" onClick={() => controller.abort()}>
            <Square />
            Stop
          </button>
        ) : (
          <>
            {viewReport && (
              <button className="soft" onClick={viewReport}>
                <FileChartColumn size={15} /> View report
              </button>
            )}
            {history && (
              <button className="soft" onClick={history}>
                <ChartNoAxesCombined size={15} />
                Run history
              </button>
            )}
            <button className="soft" onClick={configure}>
              Configure run
            </button>
            <button className="solid" disabled={!canRerun} onClick={rerun}>
              <RotateCw />
              Rerun
            </button>
          </>
        )}
      </div>
      {reportError && (
        <div role="alert" className="fieldError">
          {reportError}
        </div>
      )}
      <div className="runStats">
        <div>
          Environment<strong data-tip={environment}>{environment}</strong>
        </div>
        <div>
          Iterations
          <strong>
            {results.at(-1)?.iteration ?? 0} / {iterations}
          </strong>
        </div>
        <div>
          Duration<strong>{controller ? '…' : elapsed(duration)}</strong>
        </div>
        <div>
          Tests ({tests.length})
          <strong>
            <span className="GET">{passed} passed</span> ·{' '}
            <span className="DELETE">{tests.length - passed - skipped} failed</span>
            {skipped > 0 && <> · {skipped} skipped</>}
          </strong>
        </div>
        <div>
          Errors<strong className={errors ? 'DELETE' : ''}>{errors}</strong>
        </div>
        <div>
          Avg. response<strong>{average === null ? '–' : average + ' ms'}</strong>
        </div>
      </div>
      <div className="runFilters" role="group" aria-label="Filter requests">
        {['All', 'Passed', 'Failed', 'Skipped', 'Errors', 'Console log'].map((label) => (
          <button
            key={label}
            aria-pressed={filter === label}
            onClick={() => {
              setFilter(label)
              setSelected(-1)
              setTab(
                label === 'Failed' || label === 'Errors' || label === 'Skipped' ? 'Tests' : 'Response',
              )
            }}
          >
            {label}
            {label !== 'Console log' && (
              <span
                className={
                  label === 'Passed' ? 'GET' : label === 'Failed' || label === 'Errors' ? 'DELETE' : ''
                }
              >
                {label === 'All'
                  ? results.length === 1
                    ? '1 request'
                    : results.length + ' requests'
                  : rows.filter((row) => row.state === label).length}
              </span>
            )}
          </button>
        ))}
      </div>
      {visible.length > pageSize && (
        <div className="resultPages" role="group" aria-label="Result pages">
          <span>
            {start + 1}–{start + page.length} of {visible.length}
          </span>
          {[
            { label: 'First page', Icon: ChevronsLeft, to: 0 },
            { label: 'Previous page', Icon: ChevronLeft, to: start - pageSize },
            { label: 'Next page', Icon: ChevronRight, to: start + pageSize },
            { label: 'Last page', Icon: ChevronsRight, to: last },
          ].map(({ label, Icon, to }) => (
            <button
              key={label}
              aria-label={label}
              data-tip={label}
              disabled={to < 0 || to > last || to === start}
              onClick={() => setSelected(visible[to].index)}
            >
              <Icon size={15} />
            </button>
          ))}
        </div>
      )}
      {!active ? (
        <div className="empty">
          {controller && !results.length
            ? 'Waiting for the first result…'
            : filter === 'Console log'
              ? 'No console messages.'
              : 'No matching requests.'}
        </div>
      ) : (
        <div className={'runReview' + (filter === 'Console log' ? ' logsOnly' : '')}>
          <div className="scroll" key={filter + start}>
            {page.map(({ r, index, state }, i) => {
              const path = folders.get(r.id)
              const failure = r.tests.find((t) => !t.passed && !t.skipped)
              const message =
                r.error ||
                failure?.error ||
                (state === 'Skipped'
                  ? 'Skipped'
                  : r.tests.length
                    ? r.tests.filter((t) => t.passed && !t.skipped).length +
                      '/' +
                      r.tests.length +
                      ' tests passed'
                    : '')
              return (
                <div key={index}>
                  {page[i - 1]?.r.iteration !== r.iteration && (
                    <div className="runIteration">Iteration {r.iteration}</div>
                  )}
                  <button
                    className="runItem"
                    aria-pressed={active.index === index && filter !== 'Console log'}
                    onClick={() => {
                      if (filter === 'Console log') setFilter('All')
                      setSelected(index)
                    }}
                  >
                    <span className="runTitle">
                      <b className={r.method}>{r.method}</b>
                      <span className="runPath">
                        {path && (
                          <>
                            {path} <ChevronRight size={12} />
                          </>
                        )}{' '}
                        <strong>{r.name}</strong>
                      </span>
                    </span>
                    <span className="runUrl">
                      <span data-tip={r.url}>{r.url}</span>
                      {r.code && <span className={r.code >= 400 ? 'bad' : 'good'}>{r.code}</span>}
                      {r.ms !== undefined && <span>{r.ms} ms</span>}
                    </span>
                    {message && (
                      <span
                        className={
                          'runOutcome ' +
                          (state === 'Passed' ? 'GET' : state === 'Skipped' ? '' : 'DELETE')
                        }
                      >
                        {message}
                      </span>
                    )}
                  </button>
                  {filter === 'Console log' && <pre>{r.logs.join('\n')}</pre>}
                </div>
              )
            })}
          </div>
          {filter !== 'Console log' && (
            <RunInspector
              key={active.index}
              result={active.r}
              path={folders.get(active.r.id)}
              tab={tab}
              change={setTab}
            />
          )}
        </div>
      )}
    </div>
  )
}
