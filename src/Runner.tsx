import { Dropdown, folderOption } from './Dropdown'
import { NumberField, useNumberField } from './NumberField'
import { useState, useRef } from 'react'
import { RunOrder, useRunOrder, directions, detailLabels } from './RunOrder'
import { Play, Upload, X } from 'lucide-react'
import {
  flatten,
  selected,
  type DetailRule,
  type Workspace,
  type Entry,
  type Execution,
  type Result,
  type Config,
} from './model'
import { RunResults } from './RunResults'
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
  const order = useRunOrder(info?.node)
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
  const [started, setStarted] = useState(0)
  const [duration, setDuration] = useState(0)
  const environment = ws.environments.find((n) => n.id === envId)
  async function start() {
    if (!info) return
    const collection = selected(info.parents[0] || info.node, order.ids, drafts)
    const control = new AbortController()
    setController(control)
    running(true)
    setStatus('Running…')
    setResults([])
    const begin = performance.now()
    setStarted(begin)
    setDuration(0)
    try {
      await execute(
        {
          collection,
          runOrder: order.custom ? [...order.ids] : undefined,
          runDetails: order.details,
          environment,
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
      setDuration(performance.now() - begin)
      setController(undefined)
      running(false)
    }
  }
  return status ? (
    <RunResults
      key={started}
      name={info?.node.name ?? ''}
      environment={environment?.name ?? 'No environment'}
      paths={order.requests}
      iterations={iterations.value}
      results={results}
      status={status}
      duration={duration}
      controller={controller}
      configure={() => {
        setResults([])
        setStatus('')
      }}
      rerun={start}
    />
  ) : (
    <div className="runSetup">
      <div className="runConfig">
        <div className="form">
          <strong>Run configuration</strong>
          <label>
            Collection or folder
            <Dropdown
              label="Collection or folder"
              value={folder ?? ''}
              options={folders.map(folderOption)}
              change={(id) => {
                setFolder(id)
                order.reset()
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
          <div className="summaryOptions">
            <strong>Run summary</strong>
            <p>
              Choose which headers and bodies to keep. Bodies under 300 KB are available for this run.
            </p>
            {directions.map((side) => {
              const label = detailLabels[side] + ' details'
              const rule = order.details[side]
              return (
                <label key={side}>
                  {label}
                  <Dropdown
                    label={label}
                    value={Array.isArray(rule) ? 'selected' : rule}
                    change={(key) =>
                      order.setDetails({
                        ...order.details,
                        [side]: key === 'selected' ? [] : (key as DetailRule),
                      })
                    }
                    options={[
                      ['all', 'All requests'],
                      ['failed', 'Failures and errors'],
                      ['selected', 'Selected requests'],
                      ['none', 'None'],
                    ]}
                  />
                </label>
              )
            })}
          </div>
        </div>
        <div className="runAction">
          <button
            className="solid"
            disabled={!order.ids.size || !iterations.valid || !delay.valid || (!!file && !data)}
            onClick={start}
          >
            <Play /> Run {info?.node.name}
          </button>
        </div>
      </div>
      <RunOrder order={order} />
    </div>
  )
}
