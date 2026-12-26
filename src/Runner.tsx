import { Dropdown, folderOption } from './Dropdown'
import { NumberField, useNumberField } from './NumberField'
import { useState, useRef } from 'react'
import { Play, CheckCircle2, XCircle, ChevronRight, Square, Upload, X } from 'lucide-react'
import {
  flatten,
  selected,
  failed,
  type Workspace,
  type Entry,
  type Execution,
  type Result,
  type Config,
} from './model'
import { Assertions } from './Response'
import { Code } from './Code'
export type Execute = (
  input: Execution,
  report: (r: Result) => void,
  controller: AbortController,
) => Promise<void>
export function Runner({
  ws,
  env,
  group,
  drafts,
  execute,
  config,
  running,
}: {
  ws: Workspace
  env: string
  group?: Entry
  drafts: Record<string, Entry>
  execute: Execute
  config: Config
  running: (value: boolean) => void
}) {
  const folders = flatten(ws.collections).filter((i) => i.node.item)
  const [folder, setFolder] = useState(group?.id || folders[0]?.node.id)
  const [envId, setEnv] = useState(env)
  const info = folders.find((i) => i.node.id === folder)
  const requests = flatten(info?.node.item || []).filter((i) => i.node.request)
  const [excluded, exclude] = useState<string[]>([])
  const ids = new Set(requests.map((i) => i.node.id).filter((id) => !excluded.includes(id)))
  const iterations = useNumberField(1, 1, 1000)
  const delay = useNumberField(0, 0, 60000)
  const [stop, setStop] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [fileError, setFileError] = useState('')
  const [data, setData] = useState<object[]>()
  async function loadFile(next?: File) {
    setFile(next)
    setData(undefined)
    setFileError('')
    if (!next) return
    try {
      const parsed = JSON.parse(await next.text())
      if (
        !Array.isArray(parsed) ||
        !parsed.length ||
        !parsed.every((r) => r && typeof r === 'object' && !Array.isArray(r))
      )
        throw Error()
      if (fileInput.current?.files?.[0] !== next) return
      setData(parsed)
      iterations.edit(String(parsed.length))
    } catch {
      if (fileInput.current?.files?.[0] === next)
        setFileError('Choose a JSON file with a nonempty array of objects.')
    }
  }
  const [results, setResults] = useState<Result[]>([])
  const [status, setStatus] = useState('')
  const [controller, setController] = useState<AbortController>()
  const [detail, setDetail] = useState(-1)
  async function start() {
    if (!info) return
    const collection = selected(info.parents[0] || info.node, ids, drafts)
    const control = new AbortController()
    setController(control)
    running(true)
    setStatus('Running…')
    setResults([])
    setDetail(-1)
    try {
      await execute(
        {
          collection,
          environment: ws.environments.find((n) => n.id === envId),
          iterations: iterations.value,
          delay: delay.value,
          stop,
          data,
          ...config,
        },
        (r) => setResults((old) => [...old, r]),
        control,
      )
      setStatus('Run complete')
    } catch (e) {
      setStatus(control.signal.aborted ? 'Stopped' : String(e))
    } finally {
      setController(undefined)
      running(false)
    }
  }
  const tests = results.flatMap((r) => r.tests)
  return status ? (
    <div className="runResults">
      <div className="runStatus">
        <strong>{status}</strong>
        <span className="GET">{tests.filter((t) => t.passed).length} passed</span>
        <span className="DELETE">{tests.filter((t) => !t.passed && !t.skipped).length} failed</span>
        <span>{results.length} requests</span>
        <div className="spacer" />
        {controller ? (
          <button className="soft" onClick={() => controller.abort()}>
            <Square />
            Stop
          </button>
        ) : (
          <button className="soft" onClick={() => setStatus('')}>
            Configure run
          </button>
        )}
      </div>
      <div className="scroll">
        {results.map((r, i) => (
          <div key={i}>
            <button className="runItem" onClick={() => setDetail(i === detail ? -1 : i)}>
              <ChevronRight className={i === detail ? 'rotated' : ''} />
              {r.iteration}
              {r.skipped ? (
                'Skipped'
              ) : failed(r) ? (
                <XCircle className="DELETE" />
              ) : (
                <CheckCircle2 className="GET" />
              )}
              <b className={r.method}>{r.method}</b>
              {r.name}
              <span className="spacer" />
              {r.code} {r.status} {r.ms !== undefined && r.ms + ' ms'}
            </button>
            {detail === i && (
              <>
                <Assertions result={r} />
                {r.body && (
                  <div className="runBody">
                    <Code value={r.body} wrap />
                  </div>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  ) : (
    <div className="runSetup">
      <div className="form">
        <label>
          Collection or folder
          <Dropdown
            label="Collection or folder"
            value={folder ?? ''}
            options={folders.map(folderOption)}
            change={(id) => {
              setFolder(id)
              exclude([])
            }}
          />
        </label>
        <label>
          Environment
          <Dropdown
            label="Environment"
            value={envId}
            change={setEnv}
            options={[
              ['', 'No environment'],
              ...ws.environments.map((n): [string, string] => [n.id, n.name]),
            ]}
          />
        </label>
        <div className="pair">
          <NumberField label="Iterations" field={iterations} />
          <NumberField label="Delay (ms)" field={delay} />
        </div>
        <div className="runnerFile">
          <span>Data file (JSON array)</span>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept=".json"
            aria-label="Data file (JSON array)"
            onChange={(e) => loadFile(e.target.files?.[0])}
          />
          <div>
            <button
              type="button"
              className="fileButton"
              data-tip={file?.name}
              aria-label={file ? 'Replace data file' : 'Choose data file'}
              onClick={() => fileInput.current?.click()}
            >
              <Upload size={15} />
              <span>{file?.name || 'Choose file'}</span>
            </button>
            {file && (
              <button
                type="button"
                aria-label="Remove data file"
                data-tip=""
                onClick={() => {
                  fileInput.current!.value = ''
                  loadFile()
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
          {fileError && (
            <small className="fieldError" role="alert">
              {fileError}
            </small>
          )}
        </div>
        <label className="check">
          <input type="checkbox" checked={stop} onChange={() => setStop(!stop)} />
          Stop on error or test failure
        </label>
        <button
          className="solid"
          disabled={!ids.size || !iterations.valid || !delay.valid || (!!file && !data)}
          onClick={start}
        >
          <Play /> Run {info?.node.name}
        </button>
      </div>
      <div className="sequence">
        <label className="check">
          <input
            type="checkbox"
            checked={ids.size === requests.length}
            onChange={() => exclude(ids.size === requests.length ? [...ids] : [])}
          />
          Run order ({ids.size})
        </label>
        <div className="scroll">
          {requests.map(({ node }) => (
            <label key={node.id} className="check">
              <input
                type="checkbox"
                checked={ids.has(node.id)}
                onChange={() =>
                  exclude(
                    ids.has(node.id) ? [...excluded, node.id] : excluded.filter((id) => id !== node.id),
                  )
                }
              />
              <b className={node.request!.method}>{node.request!.method}</b>
              {node.name}
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
