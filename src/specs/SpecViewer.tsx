import { ChevronRight, FileCode2, LockKeyhole, Search, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { SpecHeader } from './SpecHeader'
import type { Action } from '../model'
import { Dropdown } from '../ui/Dropdown'
import type { SpecsState } from './useSpecs'
import { entries, inspect, type Node, type Operation } from './openapi'
import { makeCollection } from './generate'
import { Example } from './Example'
import { OperationDetails } from './OperationDetails'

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
  const { operations, servers, schemas } = api
  const [server, setServer] = useState(servers[0])
  const target = specs.operation && operations.find((op) => op.id === specs.operation)
  const [query, search] = useState(target ? target.id : '')
  const [verb, setVerb] = useState('')
  const [view, setView] = useState('Endpoints')
  const [expanded, toggle] = useState<string[]>(target ? [target.id] : [])
  const [collapsed, fold] = useState<string[]>([])
  const terms = query.trim().toLowerCase().split(/\s+/)
  function matches(...fields: string[]) {
    const content = fields.join(' ').toLowerCase()
    return terms.every((t) => content.includes(t))
  }
  const filtered = operations.filter(
    (op) =>
      (!verb || op.method === verb) &&
      matches(
        op.id,
        op.summary,
        op.operationId,
        op.description,
        ...op.tags,
        ...op.parameters.map((p) => p.name),
      ),
  )
  const groups = new Map<string, Operation[]>()
  for (const op of filtered) {
    const tag = op.tags[0]
    if (!groups.has(tag)) groups.set(tag, [])
    groups.get(tag)!.push(op)
  }
  const definitions = entries(schemas).filter(([key]) => matches(key))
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
        setServer={setServer}
        save={save}
      />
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
              options={[['', 'All methods'], ...new Set(operations.map((o) => o.method))]}
            />
            <span>
              {filtered.length} of {operations.length}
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
        <pre className="specSource">{source}</pre>
      ) : view === 'Schemas' ? (
        <div>
          {definitions.map(([name, schema]) => (
            <Schema key={name} name={name} doc={doc} schema={schema} />
          ))}
          {!definitions.length && <p>{query ? 'No matching schemas.' : 'No reusable schemas.'}</p>}
        </div>
      ) : (
        <>
          {Array.from(groups, ([name, ops]) => (
            <div key={name} className="specGroup">
              <button
                className="specGroupTitle"
                aria-expanded={!collapsed.includes(name)}
                onClick={() =>
                  fold(
                    collapsed.includes(name)
                      ? collapsed.filter((n) => n !== name)
                      : [...collapsed, name],
                  )
                }
              >
                <ChevronRight size={15} />
                {name} <span>{ops.length}</span>
              </button>
              {!collapsed.includes(name) &&
                ops.map((op) => {
                  const open = expanded.includes(op.id)
                  return (
                    <div key={op.id} className="specRow" data-verb={op.method}>
                      <button
                        className="specOperation"
                        aria-expanded={open}
                        onClick={() =>
                          toggle(open ? expanded.filter((i) => i !== op.id) : [...expanded, op.id])
                        }
                      >
                        <b>{op.method}</b>
                        <code>{op.path}</code>
                        <span>{op.summary !== op.id ? op.summary : ''}</span>
                        {op.deprecated && <em>Deprecated</em>}
                        {op.security.length > 0 && <LockKeyhole size={13} />}
                        <ChevronRight size={16} />
                      </button>
                      {open && (
                        <OperationDetails
                          doc={doc}
                          op={op}
                          server={server}
                          action={action}
                          hasCollections={hasCollections}
                        />
                      )}
                    </div>
                  )
                })}
            </div>
          ))}
          {!filtered.length && (
            <p>{operations.length ? 'No matching endpoints.' : 'No HTTP endpoints are defined.'}</p>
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
      {show && <Example doc={doc} media={{ schema }} response />}
    </details>
  )
}
