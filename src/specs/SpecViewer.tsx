import { Events } from './OperationDetails'
import { FileCode2, Search, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { SpecHeader } from './SpecHeader'
import type { Action } from '../model'
import { Dropdown } from '../ui/Dropdown'
import type { SpecsState } from './useSpecs'
import { entries, inspect, type Node, type Operation } from './openapi'
import { makeCollection } from './generate'
import { Example } from './Example'
import { Endpoints } from './Endpoints'
import { useServers } from './Servers'
import { CopyButton } from './Documentation'

type Props = { specs: SpecsState; action: Action; hasCollections: boolean }
type Document = { source: string; doc: Node }

export default function SpecViewer(props: Props) {
  const { specs, action } = props
  if (specs.loading) return <div className="empty">Loading specs…</div>
  if (specs.error || specs.current?.error)
    return (
      <div className="empty">
        {specs.error || specs.current?.error}
        <button className="soft" onClick={specs.reload}>
          Refresh
        </button>
      </div>
    )
  if (specs.missing)
    return <div className="empty">This spec is no longer available. Select another file in Specs.</div>
  if (!specs.current)
    return (
      <div className="empty specWelcome">
        <FileCode2 size={34} />
        <h2>Explore an OpenAPI spec</h2>
        <p>
          Review endpoints, parameters and examples. Open one request or save the API as a collection.
        </p>
        <button className="solid" onClick={() => action('specImport')}>
          <Upload size={16} />
          Import OpenAPI spec
        </button>
        <small>OpenAPI 3.0–3.2 and Swagger 2.0 · JSON or YAML</small>
      </div>
    )
  return (
    <LoadedSpec
      {...props}
      key={JSON.stringify([specs.current.file, specs.revision])}
      file={specs.current.file}
    />
  )
}

function LoadedSpec(props: Props & { file: string }) {
  const [data, setData] = useState<Document>()
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    props.specs
      .read(props.file)
      .then((value) => {
        if (!cancelled) setData(value)
      })
      .catch((e) => {
        if (!cancelled) setError(String(e))
      })
    return () => {
      cancelled = true
    }
  }, [])
  if (!data) return <div className="empty">{error || 'Opening spec…'}</div>
  return <Reference {...props} {...data} />
}

function Reference({
  doc,
  source,
  file,
  action,
  specs,
  hasCollections,
}: Props & Document & { file: string }) {
  const api = useMemo(() => inspect(doc), [doc])
  const { operations, servers, schemas, webhooks } = api
  const { url: server, control } = useServers(servers, doc.servers, 'Spec server')
  const target = specs.operation && operations.find((op) => op.id === specs.operation)
  const [query, search] = useState(target ? target.id : '')
  const [verb, setVerb] = useState('')
  const [view, setView] = useState('Endpoints')
  const [expanded, toggle] = useState<string[]>(
    target ? [JSON.stringify([target.tags[0], target.id])] : [],
  )
  const terms = query.trim().toLowerCase().split(/\s+/)
  function matches(...fields: string[]) {
    const content = fields.join(' ').toLowerCase()
    return terms.every((t) => content.includes(t))
  }
  const matchesOp = (op: Operation) =>
    (!verb || op.method === verb) &&
    matches(
      op.id,
      op.summary,
      op.operationId,
      op.description,
      ...op.tags,
      ...op.parameters.map((p) => p.name),
    )
  const filtered = operations.filter(matchesOp)
  const hooks = webhooks.filter(matchesOp)
  const definitions = entries(schemas).filter(
    ([key, schema]) =>
      view !== 'Schemas' ||
      matches(key, schema?.title, schema?.description, ...Object.keys(schema?.properties ?? {})),
  )
  const models = definitions.map(([name, schema]) => (
    <Schema key={name} name={name} doc={doc} schema={schema} />
  ))
  function save(items: Operation[]) {
    action('collection', makeCollection(doc, items, server))
  }
  return (
    <div className="specPage">
      <SpecHeader
        doc={doc}
        source={source}
        file={file}
        specs={specs}
        api={api}
        server={server}
        controls={control}
        save={save}
      />
      {specs.operation && !target && (
        <p className="specWarning">This operation is no longer in the spec.</p>
      )}
      <div className="specToolbar specLine">
        <div className="segmented">
          {['Endpoints', 'Schemas', 'Source'].map((name) => (
            <button
              key={name}
              className={name === view ? 'chosen' : ''}
              aria-pressed={name === view}
              onClick={() => {
                setView(name)
                search('')
              }}
            >
              {name}
            </button>
          ))}
        </div>
        {view !== 'Source' && (
          <label className="filter">
            <Search size={15} />
            <input
              placeholder={view === 'Endpoints' ? 'Filter by path, tag or operation' : 'Filter schemas'}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {query && (
              <button data-tip="" aria-label="Clear filter" onClick={() => search('')}>
                <X size={14} />
              </button>
            )}
          </label>
        )}
        {view === 'Endpoints' && (
          <>
            <Dropdown
              label="HTTP method"
              value={verb}
              change={setVerb}
              options={[
                ['', 'All methods'],
                ...new Set([...operations, ...webhooks].map((o) => o.method)),
              ]}
            />
            <span>
              {filtered.length + hooks.length} of {operations.length + webhooks.length}
            </span>
            {filtered.length > 0 && filtered.length < operations.length && (
              <button className="blue" onClick={() => save(filtered)}>
                Save filtered ({filtered.length})
              </button>
            )}
            {!!expanded.length && (
              <button className="soft" onClick={() => toggle([])}>
                Collapse all
              </button>
            )}
          </>
        )}
      </div>
      {view === 'Source' ? (
        <div className="specSource">
          <CopyButton label="Copy source" value={source} />
          <pre>{source}</pre>
        </div>
      ) : view === 'Schemas' ? (
        <div>
          {models}
          {!definitions.length && <p>{query ? 'No matching schemas.' : 'No reusable schemas.'}</p>}
        </div>
      ) : (
        <>
          <Endpoints
            doc={doc}
            filtered={filtered}
            expanded={expanded}
            toggle={toggle}
            server={server}
            action={action}
            hasCollections={hasCollections}
            link={(id) => specs.link(file, id)}
          />
          <Events title="Webhooks" doc={doc} events={hooks} />
          {!!definitions.length && !query && !verb && (
            <details className="specModels" open>
              <summary>Schemas ({definitions.length})</summary>
              {models}
            </details>
          )}
          {!filtered.length && !hooks.length && (
            <p>
              {operations.length || webhooks.length
                ? 'No matching endpoints.'
                : 'No HTTP endpoints are defined.'}
            </p>
          )}
        </>
      )}
    </div>
  )
}

function Schema({ doc, name, schema }: { doc: Node; name: string; schema: Node }) {
  const [show, setShow] = useState(false)
  return (
    <details className="specSchema" onToggle={(e) => setShow(e.currentTarget.open)}>
      <summary>{name}</summary>
      {show && <Example doc={doc} media={{ schema }} response model />}
    </details>
  )
}
