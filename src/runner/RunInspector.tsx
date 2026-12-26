import { ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Code } from '../editor/Code'
import { Assertions, BodyTools } from '../editor/Response'
import { displaySize, type Result, type Row } from '../model'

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

export function RunInspector({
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
