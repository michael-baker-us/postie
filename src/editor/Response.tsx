import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Clock3,
  Copy,
  Download,
  HardDrive,
  Save,
  Search,
  Send,
  WrapText,
} from 'lucide-react'
import type { Destination } from '../search/query'
import { useLayoutEffect, useMemo, useState } from 'react'
import { download } from '../api'
import type { PickSource } from '../capture/Capture'
import { displaySize, type Result } from '../model'
import { useLocal } from '../preferences'
import { mod } from '../ui/ControlTooltip'
import { Dropdown } from '../ui/Dropdown'
import { Code } from './Code'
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
  searchTarget,
  result,
  busy,
  capture,
  capturing,
  captureLine,
}: {
  searchTarget?: Destination
  result?: Result
  busy?: 'request' | 'download'
  capture: (pick: PickSource) => void
  capturing: boolean
  captureLine?: number
}) {
  const [tab, setTab] = useLocal('responseTab', 'Body')
  const [mode, setMode] = useLocal('responseMode', 'Pretty')
  useLayoutEffect(() => {
    if (searchTarget?.kind === 'response') {
      setTab(searchTarget.tab ?? 'Body')
      if (mode === 'Preview') setMode('Pretty')
    }
  }, [searchTarget])
  const [wrap, setWrap] = useLocal('responseWrap', true)
  const [search, setSearch] = useState(0)
  const [format, setFormat] = useLocal('responseFormat', 'Auto')
  const pretty = useMemo(() => {
    try {
      return JSON.stringify(JSON.parse(result!.body), null, 2)
    } catch {
      return null
    }
  }, [result])
  const language = format === 'Auto' ? (pretty ? 'JSON' : 'Text') : format
  const body = (mode === 'Pretty' && language === 'JSON' ? pretty : null) ?? result?.body ?? ''
  const prettyJson = mode === 'Pretty' && language === 'JSON' && !!pretty
  const tests = result?.tests || []
  const passed = tests.filter((t) => t.passed).length
  const headers = result?.headers || []
  const selectedHeaders =
    tab === 'Cookies' ? headers.filter((r) => r.key.toLowerCase() === 'set-cookie') : headers
  return (
    <>
      <div className="responseHeader">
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
                aria-label={'Capture ' + r.key + ' as a variable'}
                onClick={() => capture({ header: r })}
              >
                <BookmarkPlus size={16} />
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
                value={format}
                change={setFormat}
                options={['Auto', 'JSON', 'Text', 'JavaScript']}
              >
                {language}
              </Dropdown>
            )}
            <div className="payloadActions">
              <button
                className="captureButton"
                data-tip=""
                aria-haspopup="dialog"
                aria-label="Capture value"
                aria-expanded={capturing}
                aria-controls={capturing ? 'capture-panel' : undefined}
                aria-description={
                  capturing ? 'Close the capture panel.' : 'Save a response value as a variable.'
                }
                onClick={() => capture({})}
              >
                <BookmarkPlus size={16} />
                <span>Capture value</span>
              </button>
              <BodyTools
                body={body}
                subject="response"
                preview={mode === 'Preview'}
                wrap={wrap}
                setWrap={setWrap}
                search={() => setSearch((v) => v + 1)}
              />
            </div>
          </div>
          {mode === 'Preview' ? (
            <iframe
              aria-label="Preview"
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
              captureLine={capturing && prettyJson ? (captureLine ?? null) : undefined}
              onLineMenu={prettyJson ? (line) => capture({ line }) : undefined}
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

export function BodyTools({
  body,
  subject,
  preview,
  wrap,
  setWrap,
  search,
}: {
  body: string
  subject: 'request' | 'response'
  preview?: boolean
  wrap: boolean
  setWrap: (value: boolean) => void
  search: () => void
}) {
  const [copied, setCopied] = useState(false)
  return (
    <>
      {!preview && (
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
        aria-label={'Copy ' + subject}
        onClick={async () => {
          await navigator.clipboard.writeText(body)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        }}
      >
        {copied ? <Check /> : <Copy />}
      </button>
      {!preview && (
        <button
          data-tip=""
          aria-label={'Search ' + subject}
          aria-keyshortcuts={mod + '+F'}
          onClick={() => search()}
        >
          <Search />
        </button>
      )}
    </>
  )
}
