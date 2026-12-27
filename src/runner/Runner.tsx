import { Play, Upload, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import {
  flatten,
  selected,
  type Config,
  type DetailRule,
  type Entry,
  type Execution,
  type Info,
  type Result,
  type Workspace,
} from '../model'
import { Dropdown, folderOption } from '../ui/Dropdown'
import { NumberField, useNumberField } from '../ui/NumberField'
import { detailLabels, directions, RunOrder, useRunOrder } from './RunOrder'
import { parseRunData } from './runData'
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
  group?: Info
  drafts: Record<string, Entry>
  execute: Execute
  config: Config
  running: (value: boolean) => void
}) {
  const [collectionId, setCollectionId] = useState(group?.parents[0]?.id ?? group?.node.id ?? '')
  const [folderId, setFolderId] = useState(group?.parents.length ? group.node.id : '')
  const [envId, setEnv] = useState(env)
  const collection = ws.collections.find((node) => node.id === collectionId)
  const folders = useMemo(
    () => flatten(collection?.item ?? []).filter(({ node }) => node.item),
    [collection],
  )
  const scope = folderId ? folders.find(({ node }) => node.id === folderId)?.node : collection
  const order = useRunOrder(scope)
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
      const parsed = await parseRunData(next.name, await next.text())
      if (fileInput.current?.files?.[0] !== next) return
      setData(parsed)
      iterations.edit(String(parsed.length))
    } catch (error) {
      if (fileInput.current?.files?.[0] === next)
        setFileError(error instanceof Error ? error.message : 'Unable to read the data file.')
    }
  }
  const [results, setResults] = useState<Result[]>([])
  const [status, setStatus] = useState('')
  const [controller, setController] = useState<AbortController>()
  const [started, setStarted] = useState(0)
  const [duration, setDuration] = useState(0)
  const environment = ws.environments.find((n) => n.id === envId)
  async function start() {
    if (!collection || !scope || !order.ids.size) return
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
          collection: selected(collection, order.ids, drafts),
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
      name={scope?.name ?? ''}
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
            Collection
            <Dropdown
              label="Collection"
              value={collectionId}
              options={ws.collections.map((node) => [node.id, node.name])}
              change={(id) => {
                setCollectionId(id)
                setFolderId('')
                order.reset()
              }}
            >
              {!collection ? (
                <span>{ws.collections.length ? 'Select a collection' : 'No collections'}</span>
              ) : undefined}
            </Dropdown>
          </label>
          <label>
            Folder
            <Dropdown
              label="Folder"
              value={folderId}
              options={folders.length ? [['', 'Entire collection'], ...folders.map(folderOption)] : []}
              change={(id) => {
                setFolderId(id)
                order.reset()
              }}
            >
              {!folders.length ? (
                <span>{collection ? 'No folders' : 'Select a collection first'}</span>
              ) : undefined}
            </Dropdown>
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
            <div>
              <span>Data file (CSV or JSON)</span>
              {data && (
                <span className="rowCount" role="status">
                  {data.length} {data.length === 1 ? 'row' : 'rows'}
                </span>
              )}
            </div>
            <input
              ref={fileInput}
              hidden
              type="file"
              accept=".csv,.json"
              aria-label="Data file (CSV or JSON)"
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
            <Play /> Run {scope?.name ?? 'collection'}
          </button>
        </div>
      </div>
      <RunOrder order={order} />
    </div>
  )
}
