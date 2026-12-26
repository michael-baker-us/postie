import { useState } from 'react'
import { Play, CheckCircle2, XCircle, ChevronRight, Square } from 'lucide-react'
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
  const [iterations, setIterations] = useState(1)
  const [delay, setDelay] = useState(0)
  const [stop, setStop] = useState(false)
  const [data, setData] = useState<object[]>()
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
          iterations,
          delay,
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
          <select
            value={folder}
            onChange={(e) => {
              setFolder(e.target.value)
              exclude([])
            }}
          >
            {folders.map(({ node, parents }) => (
              <option key={node.id} value={node.id}>
                {[...parents, node].map((n) => n.name).join(' / ')}
              </option>
            ))}
          </select>
        </label>
        <label>
          Environment
          <select value={envId} onChange={(e) => setEnv(e.target.value)}>
            <option value="">No environment</option>
            {ws.environments.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            Iterations
            <input
              type="number"
              min={1}
              max={1000}
              value={iterations}
              onChange={(e) => setIterations(+e.target.value)}
            />
          </label>
          <label>
            Delay (ms)
            <input
              type="number"
              min={0}
              max={60000}
              value={delay}
              onChange={(e) => setDelay(+e.target.value)}
            />
          </label>
        </div>
        <label>
          Data file (JSON array)
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const input = e.target
              setData(undefined)
              if (!input.files?.[0]) return
              try {
                const parsed = JSON.parse(await input.files[0].text())
                if (
                  !Array.isArray(parsed) ||
                  !parsed.length ||
                  !parsed.every((r) => r && typeof r === 'object' && !Array.isArray(r))
                )
                  throw Error()
                setData(parsed)
                setIterations(parsed.length)
              } catch {
                input.value = ''
                alert('Select a JSON array of objects.')
              }
            }}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={stop} onChange={() => setStop(!stop)} />
          Stop on error or test failure
        </label>
        <button
          className="solid"
          disabled={!ids.size || iterations < 1 || iterations > 1000 || delay < 0 || delay > 60000}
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
