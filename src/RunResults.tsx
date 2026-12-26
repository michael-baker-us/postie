import { useMemo, useState } from 'react'
import { ChevronRight, RotateCw, Square } from 'lucide-react'
import { Code } from './Code'
import { Assertions, BodyTools } from './Response'
import { displaySize, failed, type Info, type Result, type Row } from './model'

function Headers({ rows }: { rows: Row[] }) {
  return (
    <div className="headerlist">
      {rows.map((row, i) => (
        <div key={i}>
          <b>{row.key}</b>
          <span>{row.value}</span>
        </div>
      ))}
      {!rows.length && <p>No headers.</p>}
    </div>
  )
}

function Payload({ value, subject }: { value: string | null; subject: 'request' | 'response' }) {
  const [raw, setRaw] = useState(false)
  const [wrap, setWrap] = useState(true)
  const [search, setSearch] = useState(0)
  const pretty = useMemo(() => {
    if (!value) return
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return
    }
  }, [value])
  if (value === null)
    return <p className="runNotice">This body was 300 KB or larger. Only the headers were kept.</p>
  if (!value) return <p className="runNotice">No {subject} body.</p>
  const body = raw ? value : (pretty ?? value)
  return (
    <>
      <div className="runBodyTools">
        {pretty && (
          <div className="segmented">
            {['Pretty', 'Raw'].map((label, i) => (
              <button key={label} className={raw === !!i ? 'chosen' : ''} onClick={() => setRaw(!!i)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="spacer" />
        <BodyTools
          subject={subject}
          body={body}
          wrap={wrap}
          setWrap={setWrap}
          search={() => setSearch((v) => v + 1)}
        />
      </div>
      <Code
        value={body}
        language={pretty && !raw ? 'json' : 'text'}
        search={search}
        searchSubject={subject}
        wrap={wrap}
      />
    </>
  )
}

function RequestDetails({ result }: { result: Result }) {
  const [headers, setHeaders] = useState(false)
  const details = result.requestDetails
  return (
    <>
      <div className="sentUrl">
        <b className={result.method}>{result.method}</b>
        {result.url}
      </div>
      {!details ? (
        <p className="runNotice">
          {result.url ? 'Request details weren’t kept for this request.' : 'No request was sent.'}
        </p>
      ) : (
        <>
          <div className="tabs">
            <button className={!headers ? 'active' : ''} onClick={() => setHeaders(false)}>
              Body
            </button>
            <button className={headers ? 'active' : ''} onClick={() => setHeaders(true)}>
              Request headers <em>({details.headers.length})</em>
            </button>
          </div>
          {headers ? (
            <Headers rows={details.headers} />
          ) : (
            <Payload value={details.body} subject="request" />
          )}
        </>
      )}
    </>
  )
}

function Inspector({
  result: r,
  path,
  tab,
  change,
}: {
  result: Result
  path?: string
  tab: string
  change: (s: string) => void
}) {
  return (
    <section className="runInspector" aria-label="Request results">
      <div className="runTitle">
        <b className={r.method}>{r.method}</b>
        <span className="runPath">
          {path && (
            <>
              {path} <ChevronRight size={12} />
            </>
          )}{' '}
          <strong>{r.name}</strong>
        </span>
      </div>
      <div className="runDetailBar">
        <div className="segmented">
          {['Response', 'Headers', 'Request', 'Tests'].map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              className={tab === t ? 'chosen' : ''}
              onClick={() => change(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="metrics">
          {r.code && (
            <span className={r.code >= 400 ? 'bad' : 'good'}>
              {r.code} {r.status}
            </span>
          )}
          {r.ms !== undefined && <span>{r.ms} ms</span>}
          {r.bytes !== undefined && <span>{displaySize(r.bytes)}</span>}
        </div>
      </div>
      {tab === 'Tests' ? (
        <Assertions result={r} />
      ) : tab === 'Request' ? (
        <RequestDetails result={r} />
      ) : r.skipped ? (
        <p className="runNotice">This request was skipped.</p>
      ) : !r.code ? (
        <p className="runNotice">{r.error || 'No response received.'}</p>
      ) : r.responseHidden ? (
        <p className="runNotice">Response details weren’t kept for this request.</p>
      ) : tab === 'Headers' ? (
        <Headers rows={r.headers} />
      ) : (
        <Payload value={r.bodyOmitted ? null : r.body} subject="response" />
      )}
    </section>
  )
}

function outcome(r: Result) {
  if (r.error) return 'Errors'
  if (r.skipped) return 'Skipped'
  if (failed(r) || (r.code ?? 0) >= 400) return 'Failed'
  if (r.tests.length && r.tests.every((t) => t.skipped)) return 'Skipped'
  return 'Passed'
}

function elapsed(ms: number) {
  return ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s'
}

export function RunResults({
  name,
  environment,
  iterations,
  paths,
  results,
  status,
  duration,
  controller,
  configure,
  rerun,
}: {
  name: string
  environment: string
  iterations: number
  paths: Info[]
  results: Result[]
  status: string
  duration: number
  controller?: AbortController
  configure: () => void
  rerun: () => void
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
  const times = results.filter((r) => r.ms !== undefined)
  const average = times.length
    ? Math.round(times.reduce((sum, r) => sum + r.ms, 0) / times.length) + ' ms'
    : '–'
  const rows = results.map((r, index) => ({ r, index, state: outcome(r) }))
  const visible = rows.filter(
    ({ r, state }) =>
      filter === 'All' || state === filter || (filter === 'Console log' && r.logs.length),
  )
  const active = visible.find((row) => row.index === selected) ?? visible[0]
  const errors = rows.filter((row) => row.state === 'Errors').length
  return (
    <div className="runResults">
      <div className="runStatus">
        <strong>{name}</strong>
        <span role="status">{status}</span>
        <div className="spacer" />
        {controller ? (
          <button className="soft" onClick={() => controller.abort()}>
            <Square />
            Stop
          </button>
        ) : (
          <>
            <button className="soft" onClick={configure}>
              Configure run
            </button>
            <button className="solid" onClick={rerun}>
              <RotateCw />
              Rerun
            </button>
          </>
        )}
      </div>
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
          Avg. response<strong>{average}</strong>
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
          <div className="scroll" key={filter}>
            {visible.map(({ r, index, state }, i) => {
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
                  {visible[i - 1]?.r.iteration !== r.iteration && (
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
            <Inspector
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
