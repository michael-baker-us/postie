import { Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  flatten,
  selected,
  type Config,
  type DetailRule,
  type Entry,
  type Info,
  type Workspace,
} from '../model'
import { Dropdown, folderOption } from '../ui/Dropdown'
import { NumberField, useNumberField } from '../ui/NumberField'
import { detailLabels, directions, RunOrder, useRunOrder } from './RunOrder'
import { useRunFile } from './RunFile'
import { useProfiles } from './useProfiles'
import { layoutOf, type Plan, type Profile } from './profiles'
import { ProfileBar } from './ProfileBar'
import { RunHistory } from './RunHistory'
import { useCollectionRun, type Execute } from './useCollectionRun'
import { RunResults } from './RunResults'
import { useReport, ReportPreview } from './report/ReportPreview'

type RunnerProps = {
  initial?: { profile: Profile; start?: number }
  ws: Workspace
  env: string
  group?: Info
  drafts: Record<string, Entry>
  execute: Execute
  config: Config
  running: (value: boolean) => void
}
export function Runner(props: RunnerProps) {
  const library = useProfiles(props.ws, props.initial?.profile)
  return <RunSession key={library.session} {...props} library={library} />
}

function RunSession({
  initial,
  ws,
  env,
  group,
  drafts,
  execute,
  config,
  running,
  library,
}: RunnerProps & { library: ReturnType<typeof useProfiles> }) {
  const { current } = library
  const [showHistory, setShowHistory] = useState(library.session === 0 && initial?.start != null)
  const [collectionId, setCollectionId] = useState(
    current?.collectionId ?? group?.parents[0]?.id ?? group?.node.id ?? '',
  )
  const [folderId, setFolderId] = useState(
    current?.folderId ?? (group?.parents.length ? group.node.id : ''),
  )
  const [envId, setEnv] = useState(current?.envId ?? env)
  const collection = ws.collections.find((node) => node.id === collectionId)
  const folders = useMemo(
    () => flatten(collection?.item ?? []).filter(({ node }) => node.item),
    [collection],
  )
  const scope = folderId ? folders.find(({ node }) => node.id === folderId)?.node : collection
  const order = useRunOrder(scope, current)
  const iterations = useNumberField(current?.iterations ?? 1, 1, 1000)
  const delay = useNumberField(current?.delay ?? 0, 0, 60000)
  const [stop, setStop] = useState(current?.stop ?? false)
  const { data, fileName, fileField, fileReady } = useRunFile(iterations, current?.fileName)
  const environment = ws.environments.find((n) => n.id === envId)
  const plan: Plan = {
    collectionId,
    folderId,
    envId,
    iterations: iterations.value,
    delay: delay.value,
    stop,
    fileName,
    selected: [...order.ids],
    layout: layoutOf(order.root?.item ?? []),
    details: order.details,
  }
  const dirty =
    !!current &&
    (Object.keys(plan) as (keyof Plan)[]).some(
      (key) => JSON.stringify(plan[key]) !== JSON.stringify(current[key]),
    )
  const missing = (collectionId && !collection) || (folderId && !scope) || (envId && !environment)
  const valid = !missing && !!order.ids.size && iterations.valid && delay.valid && fileReady
  const needsSave = library.record && dirty
  const canRun = valid && !needsSave
  const history = () => setShowHistory(true)
  const report = useReport({
    name: current?.name,
    collection: collection?.name ?? '',
    folder: folders.find(({ node }) => node.id === folderId)?.node.name,
    environment: environment?.name ?? 'No environment',
    iterations: iterations.value,
    paths: order.requests,
  })
  const { run, status, results, started, duration, controller, recordMessage, configure } =
    useCollectionRun(
      execute,
      running,
      library.record && collection
        ? (summary) => library.recordRun(summary, selected(collection, null, drafts))
        : undefined,
      library.report ? report.generate : undefined,
    )

  async function start() {
    if (!collection || !scope || !canRun) return
    report.reset()
    await run({
      collection: selected(collection, order.ids, drafts),
      runOrder: order.custom ? [...order.ids] : undefined,
      runDetails: order.details,
      environment,
      iterations: iterations.value,
      delay: delay.value,
      stop,
      data,
      ...config,
    })
  }
  if (report.preview && report.file)
    return <ReportPreview file={report.file} back={() => report.show(false)} />
  if (showHistory)
    return (
      <RunHistory
        initialStart={library.session === 0 ? initial?.start : undefined}
        name={current!.name}
        requests={order.requests}
        load={library.history}
        back={() => setShowHistory(false)}
      />
    )
  return status ? (
    <RunResults
      key={started}
      name={current?.name ?? scope?.name ?? ''}
      history={current ? history : undefined}
      recordMessage={recordMessage}
      viewReport={report.file ? () => report.show(true) : undefined}
      reportError={report.error}
      environment={environment?.name ?? 'No environment'}
      paths={order.requests}
      iterations={iterations.value}
      results={results}
      status={status}
      duration={duration}
      controller={controller}
      configure={configure}
      rerun={start}
    />
  ) : (
    <>
      <ProfileBar
        {...library}
        valid={valid}
        dirty={dirty}
        save={(name, copy) => library.save(plan, name, copy)}
        history={history}
      />
      {library.error && (
        <div role="alert" className="profileWarning">
          Could not load configurations. {library.error}
        </div>
      )}
      {missing ? (
        <div role="alert" className="profileWarning">
          A saved collection, folder or environment is missing. Choose a replacement.
        </div>
      ) : needsSave ? (
        <div role="alert" className="profileWarning">
          Save changes before recording, or turn off Record history for this run.
        </div>
      ) : (
        dirty && (
          <div className="profileWarning">
            Unsaved configuration changes. Review the selected requests before running.
          </div>
        )
      )}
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
                options={
                  folders.length || folderId
                    ? [['', 'Entire collection'], ...folders.map(folderOption)]
                    : []
                }
                change={(id) => {
                  setFolderId(id)
                  order.reset()
                }}
              >
                {folderId && !scope ? (
                  <span>Missing folder</span>
                ) : !folders.length ? (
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
              >
                {envId && !environment ? <span>Missing environment</span> : undefined}
              </Dropdown>
            </label>
            <div className="pair">
              <NumberField label="Iterations" field={iterations} />
              <NumberField label="Delay (ms)" field={delay} />
            </div>
            {fileField}
            <label className="check">
              <input type="checkbox" checked={stop} onChange={() => setStop(!stop)} />
              Stop on error or test failure
            </label>
            <div className="summaryOptions">
              <strong>Run summary</strong>
              <p>Only bodies under 300 KB are kept.</p>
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
            <button className="solid" disabled={!canRun} onClick={start}>
              <Play /> Run {scope?.name ?? 'collection'}
            </button>
          </div>
        </div>
        <RunOrder order={order} />
        <div className="runReportOption">
          <label className="check">
            <input type="checkbox" checked={library.report} onChange={library.toggleReport} />
            Download HTML report after run
          </label>
          <p>
            {library.report
              ? 'Includes retained details and logs. Check for secrets before sharing.'
              : 'One offline file with test results, timings and the details you choose.'}
          </p>
        </div>
      </div>
    </>
  )
}
