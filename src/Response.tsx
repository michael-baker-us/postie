import { mod } from './ControlTooltip'
import { useState, useMemo, useRef, useLayoutEffect } from 'react'
import {
  Copy,
  Download,
  Search,
  WrapText,
  Save,
  Check,
  AlertCircle,
  Send,
  Clock3,
  HardDrive,
  Variable,
} from 'lucide-react'
import type { PickSource } from './Capture'
import { displaySize, download, type Result } from './model'
import { Code } from './Code'
import { Dropdown } from './Editor'
import { PaneTabs } from './SplitView'

export function Assertions({ result }: { result: Result }) {
  return (
    <div className="assertions">
      {result.error && <p className="error">{result.error}</p>}
      {result.tests.map((t, i) => (
        <div key={i} className="test">
          <b className={t.skipped ? '' : t.passed ? 'GET' : 'DELETE'}>
            {t.skipped ? 'SKIP' : t.passed ? 'PASS' : 'FAIL'}
          </b>
          {t.name}
          {t.error && <small>{t.error}</small>}
        </div>
      ))}
      {!result.tests.length && !result.error && <p>Add tests in Scripts → Post-response.</p>}
    </div>
  )
}

export function Response({
  result,
  busy,
  capture,
}: {
  result?: Result
  busy?: 'request' | 'download'
  capture: (pick: PickSource) => void
}) {
  const header = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = header.current!
    const panes = element.closest<HTMLElement>('.panes')
    if (!panes) return
    // In side-by-side view the status and timing may wrap below the tabs.
    const observer = new ResizeObserver(([entry]) => {
      panes.style.setProperty('--response-header', entry.borderBoxSize[0].blockSize + 'px')
    })
    observer.observe(element, { box: 'border-box' })
    return () => {
      observer.disconnect()
      panes.style.removeProperty('--response-header')
    }
  }, [])
  const [tab, setTab] = useState('Body')
  const [mode, setMode] = useState('Pretty')
  const [copied, setCopied] = useState(false)
  const [wrap, setWrap] = useState(true)
  const [search, setSearch] = useState(0)
  const [format, setFormat] = useState('')
  const pretty = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(result!.body), null, 2)
    } catch {
      return null
    }
  }, [result])
  const language = format || (pretty ? 'JSON' : 'Text')
  const body = (mode === 'Pretty' && language === 'JSON' ? pretty : null) ?? result?.body ?? ''
  const tests = result?.tests || []
  const passed = tests.filter((t) => t.passed).length
  const headers = result?.headers || []
  const selectedHeaders =
    tab === 'Cookies' ? headers.filter((r) => r.key.toLowerCase() === 'set-cookie') : headers
  return (
    <>
      <div className="responseHeader" ref={header}>
        <div className="responsebar">
          {result && !busy ? (
            <PaneTabs>
              {['Body', 'Cookies', 'Headers', 'Test Results'].map((n) => (
                <button className={n === tab ? 'active' : ''} key={n} onClick={() => setTab(n)}>
                  {n}
                  {n === 'Headers' && <em>({headers.length})</em>}
                  {n === 'Test Results' && tests.length > 0 && (
                    <span className={passed === tests.length ? 'good' : 'bad'}>
                      {passed}/{tests.length}
                    </span>
                  )}
                </button>
              ))}
            </PaneTabs>
          ) : (
            <strong>Response</strong>
          )}
        </div>
        {result?.code && !busy && (
          <div className="metrics">
            <b className={result.code < 400 ? 'good' : 'bad'}>
              {result.code} {result.status}
            </b>
            <span data-tip="Response time">
              <Clock3 size={14} />
              {result.ms} ms
            </span>
            <span data-tip="Body size">
              <HardDrive size={14} />
              {displaySize(result.bytes)}
            </span>
            {!result.filename && (
              <>
                <div className="vr" />
                <button
                  data-tip=""
                  aria-label="Save response to file"
                  onClick={() => download(result.name + (pretty ? '.json' : '.txt'), body)}
                >
                  <Save size={16} />
                  <span>Save Response</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {busy === 'download' ? (
        <div className="empty" role="status">
          <Download size={24} />
          Downloading response…
        </div>
      ) : busy || !result || result.skipped ? (
        <div className="empty">
          <Send size={32} />
          {busy
            ? 'Sending request…'
            : result?.skipped
              ? 'Request skipped'
              : 'Send a request to get a response'}
        </div>
      ) : tab === 'Test Results' ? (
        <Assertions result={result} />
      ) : !result.code ? (
        <div className="empty">
          <AlertCircle size={30} />
          {result.error || 'No response'}
        </div>
      ) : tab !== 'Body' ? (
        <div className="headerlist">
          {selectedHeaders.map((r, i) => (
            <div key={i}>
              <b>{r.key}</b>
              <span>{r.value}</span>
              <button
                data-tip=""
                aria-label={'Save ' + r.key + ' as variable'}
                onClick={() => capture({ header: r })}
              >
                <Variable size={16} />
              </button>
            </div>
          ))}
          {!selectedHeaders.length && <p>No {tab.toLowerCase()} returned.</p>}
        </div>
      ) : result.filename ? (
        <>
          {result.error && <div className="error">{result.error}</div>}
          <div className="empty downloaded" role="status">
            <Download size={24} />
            <div>
              <strong>Download started</strong>
              <div>{result.filename}</div>
            </div>
          </div>
        </>
      ) : (
        <>
          {result.error && <div className="error">{result.error}</div>}
          <div className="payloadToolbar toolbar">
            <div className="segmented">
              {['Pretty', 'Raw', 'Preview'].map((m) => (
                <button key={m} onClick={() => setMode(m)} className={m === mode ? 'chosen' : ''}>
                  {m}
                </button>
              ))}
            </div>
            {mode === 'Pretty' && (
              <Dropdown
                label="Response format"
                value={language}
                change={setFormat}
                options={['JSON', 'Text', 'JavaScript']}
              />
            )}
            <div className="spacer" />
            <button
              className="captureButton"
              data-tip=""
              aria-label="Save as variable"
              onClick={() => capture({})}
            >
              <Variable size={16} />
              <span>Save as variable</span>
            </button>
            {mode !== 'Preview' && (
              <button
                data-tip=""
                aria-label="Wrap lines"
                aria-pressed={wrap}
                aria-description={
                  wrap
                    ? 'Long lines wrap to fit the response pane.'
                    : 'Scroll horizontally to read long lines.'
                }
                className={wrap ? 'blue' : ''}
                onClick={() => setWrap(!wrap)}
              >
                <WrapText />
              </button>
            )}
            <button
              data-tip=""
              aria-label="Copy response"
              onClick={async () => {
                await navigator.clipboard.writeText(body)
                setCopied(true)
                setTimeout(() => setCopied(false), 1600)
              }}
            >
              {copied ? <Check /> : <Copy />}
            </button>
            {mode !== 'Preview' && (
              <button
                data-tip=""
                aria-label="Search response"
                aria-keyshortcuts={mod + '+F'}
                onClick={() => setSearch((v) => v + 1)}
              >
                <Search />
              </button>
            )}
          </div>
          {mode === 'Preview' ? (
            <iframe
              title="Preview"
              sandbox=""
              srcDoc={
                '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:;">' +
                (pretty
                  ? '<pre>' + pretty.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</pre>'
                  : body)
              }
            />
          ) : (
            <Code
              onLineMenu={
                mode === 'Pretty' && language === 'JSON' && pretty
                  ? (line) => capture({ line })
                  : undefined
              }
              search={search}
              wrap={wrap}
              value={body}
              language={mode === 'Pretty' ? language.toLowerCase() : 'text'}
            />
          )}
        </>
      )}
    </>
  )
}
