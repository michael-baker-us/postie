import { BookmarkPlus, Check, Copy, Info, RefreshCw, X } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { resolveCapture } from '../../server/resolveCapture.ts'
import type { Capture, CaptureSource, Entry, Result, Row } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { Conditions, incomplete } from './Conditions'
import { FieldPicker } from './FieldPicker'
import { fields, pathName, serialize, sourceName } from './captureFields'

export type PickSource = { line?: number; header?: Row; rule?: Capture }

function suggest(source: CaptureSource) {
  const name =
    source.kind === 'header'
      ? source.header
      : source.kind === 'json'
        ? source.path.findLast((k) => typeof k === 'string')
        : ''
  return String(name || 'response')
    .replace(/[{}\r\n]/g, '')
    .trim()
}

function initialSource(pick: PickSource, result: Result, body: unknown): CaptureSource | undefined {
  if (pick.rule) return pick.rule.source
  if (pick.header) {
    const header = pick.header.key
    const index = result.headers
      .filter((r) => r.key.toLowerCase() === header.toLowerCase())
      .indexOf(pick.header)
    return { kind: 'header', header, index }
  }
  if (body == null) return { kind: 'body' }
  if (pick.line || typeof body !== 'object') {
    for (const f of fields(body)) if (!pick.line || f.line === pick.line) return f.source
  }
}

function resolve(source: CaptureSource, result: Result, body: unknown) {
  if (source.kind === 'json') return resolveCapture(body, source)
  const value =
    source.kind === 'body'
      ? result.body
      : result.headers.filter((r) => r.key.toLowerCase() === source.header.toLowerCase())[source.index]
          ?.value
  return { value, count: 1, index: undefined }
}

export function CaptureForm({
  result,
  pick,
  environment,
  collection,
  rules,
  draft,
  highlight,
  close,
  save,
}: {
  result: Result
  pick: PickSource
  environment?: Entry
  collection: Row[]
  rules?: Capture[]
  draft: boolean
  highlight: (line?: number) => void
  close: () => void
  save: (rule: Capture, value: string | undefined, refresh: boolean) => Promise<void>
}) {
  const body = useMemo(() => {
    try {
      return JSON.parse(result.body)
    } catch {
      return undefined
    }
  }, [result.body])
  const [source, choose] = useState(() => initialSource(pick, result, body))
  const [changingField, setChangingField] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const [customName, setCustomName] = useState(!!pick.rule)
  const [name, rename] = useState(pick.rule?.key ?? (source ? suggest(source) : ''))
  const [scope, setScope] = useState<Capture['scope']>(
    pick.rule?.scope ?? (environment ? 'environment' : 'collection'),
  )
  const [refresh, setRefresh] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [copied, copy] = useState('')
  const preview = useMemo(() => source && resolve(source, result, body), [source, result, body])
  const hasFields = body != null && typeof body === 'object' && (!source || source.kind === 'json')
  const match = source?.kind === 'json' ? source.match : undefined
  const pending = incomplete(match)
  const resolvedPath =
    source?.kind === 'json' &&
    match &&
    match.at >= 0 &&
    preview?.index !== undefined &&
    preview.value != null &&
    !pending
      ? pathName(source.path.map((part, i) => (i === match.at ? preview.index! : part)))
      : undefined
  function workspace(form?: ReactNode) {
    return (
      <section
        className="captureWorkspace"
        role="dialog"
        id="capture-panel"
        aria-labelledby="capture-title"
      >
        <div className="captureTitle">
          <BookmarkPlus size={17} className="blue" />
          <strong id="capture-title">{pick.rule ? 'Edit response variable' : 'Capture value'}</strong>
          <span className="vr" />
          <span className="captureRequest">{result.name}</span>
          <div className="spacer" />
          <button
            data-tip=""
            aria-label="Close capture panel"
            aria-keyshortcuts="Escape"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
        <div className="captureBody">
          {hasFields && (
            <FieldPicker
              highlightLine={highlight}
              body={body}
              selected={!changingField && source?.kind === 'json' ? source : undefined}
              resolvedPath={resolvedPath}
              choose={(s) => {
                setChangingField(false)
                const sameArray =
                  match &&
                  match.at >= 0 &&
                  source?.kind === 'json' &&
                  typeof s.path[match.at] === 'number' &&
                  source.path.slice(0, match.at).every((part, i) => part === s.path[i])
                choose(sameArray || match?.at === -1 ? { ...s, match } : s)
                if (!customName) rename(suggest(s))
                setError('')
                nameInput.current?.focus()
              }}
            />
          )}
          {form}
        </div>
      </section>
    )
  }
  if (changingField || !source || !preview) return workspace()
  const key = name.trim()
  const variables = scope === 'environment' ? environment?.values : collection
  const existing = variables?.some((v) => v.key === key)
  const replacing = rules?.some((r) => r !== pick.rule && r.key === key && r.scope === scope)
  const shadowed =
    scope === 'collection' && environment?.values?.some((v) => v.key === key && !v.disabled)
  const invalid = !key || /[{}\r\n]/.test(key)
  const noEnv = scope === 'environment' && !environment
  const scopes: [string, string][] = [['collection', 'Collection · session only']]
  if (environment || noEnv)
    scopes.unshift(['environment', 'Environment · ' + (environment?.name || 'None selected')])
  const failed = !!match && !(result.code && result.code >= 200 && result.code < 300)
  const unavailable = preview.value == null || noEnv || failed
  const value = unavailable || pending ? undefined : serialize(preview.value)
  const { count } = preview
  function statusText() {
    if (pending) return 'Complete the conditions to see a preview'
    if (noEnv) return 'No active environment'
    if (failed) return 'Waiting for a successful response'
    if (match?.pick === 'unique' && count > 1)
      return count + ' matches · Refine the conditions or choose first or last'
    if (!count) return 'No match in this response'
    if (unavailable) return 'Field is missing or null'
    if (resolvedPath) return count + (count === 1 ? ' match' : ' matches') + ' · ' + resolvedPath
    return match ? 'Conditions met' : 'Current value'
  }
  return workspace(
    <form
      noValidate
      autoComplete="off"
      className="capture captureForm"
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving || invalid || pending || (unavailable && !refresh)) return
        setSaving(true)
        try {
          await save({ source, scope, key }, value, refresh)
          close()
        } catch (e) {
          setError((e as Error).message)
          setSaving(false)
        }
      }}
    >
      <div className="captureSectionHead">
        <strong>Variable details</strong>
        {source.kind === 'json' && body != null && typeof body === 'object' && (
          <button className="blue changeField" type="button" onClick={() => setChangingField(true)}>
            Change field
          </button>
        )}
      </div>
      <div className="captureScroll">
        <div className="sourceLine">
          <span>{source.kind === 'header' ? 'Header' : 'Source'}</span>
          <code>{sourceName(source)}</code>
        </div>
        {source.kind === 'json' && (
          <Conditions
            key={JSON.stringify(source.path)}
            body={body}
            source={source}
            change={(match) => choose({ ...source, match })}
          />
        )}
        <div
          className={'capturePreview ' + (value !== undefined ? 'ready' : pending ? '' : 'warning')}
          aria-live="polite"
        >
          <div>
            {value !== undefined ? <Check size={15} /> : <Info size={15} />} {statusText()}
          </div>
          {value !== undefined ? (
            <code>{value || '""'}</code>
          ) : (
            !pending && (
              <p>
                {refresh
                  ? 'Save the rule now. The variable will stay unchanged until a future response matches.'
                  : 'Choose another field or adjust the conditions.'}
              </p>
            )
          )}
        </div>
        <div className="variableTarget">
          <label>
            Variable name
            <input
              type="text"
              ref={nameInput}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              required
              aria-invalid={invalid}
              aria-describedby={invalid ? 'captureNameError' : undefined}
              placeholder="e.g. productId"
              value={name}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                setCustomName(true)
                rename(e.target.value)
              }}
            />
          </label>
          <label>
            Save to
            <Dropdown
              label="Save to"
              value={scope}
              change={(key) => setScope(key as Capture['scope'])}
              options={scopes}
            />
          </label>
        </div>
        {invalid ? (
          <p id="captureNameError" className="notice" role="alert">
            {key ? 'Enter the variable name without braces.' : 'Enter a variable name.'}
          </p>
        ) : (
          <div className="useVariable">
            Use
            <button
              type="button"
              data-tip={copied === key ? 'Copied' : 'Copy variable reference'}
              aria-label={'Copy {{' + key + '}}'}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText('{{' + key + '}}')
                  copy(key)
                } catch {
                  setError('Could not copy the variable reference.')
                }
              }}
            >
              <code>{'{{' + key + '}}'}</code>
              {copied === key ? <Check size={13} /> : <Copy size={13} />}
            </button>{' '}
            in a URL, header or body
          </div>
        )}
        {!pick.rule && (
          <div className="captureTiming">
            <div className="captureMode">
              <strong>Update variable</strong>
              <div className="segmented" role="group" aria-label="Update variable">
                <button
                  type="button"
                  className={!refresh ? 'chosen' : ''}
                  aria-pressed={!refresh}
                  onClick={() => setRefresh(false)}
                >
                  Save once
                </button>
                <button
                  type="button"
                  className={refresh ? 'chosen' : ''}
                  aria-pressed={refresh}
                  onClick={() => setRefresh(true)}
                >
                  <RefreshCw size={13} /> Auto-update
                </button>
              </div>
            </div>
            <p>
              {!refresh
                ? 'Save only the value from this response.'
                : draft
                  ? 'Save the request to keep this rule for future runs.'
                  : match
                    ? 'Update after successful responses that meet the conditions.'
                    : 'Update after each successful run of this request.'}
            </p>
          </div>
        )}
        {replacing && (
          <p className="notice">
            {refresh
              ? 'This will replace the existing capture rule.'
              : 'The existing rule will still update this variable on future runs.'}
          </p>
        )}
        {existing && !pick.rule && value !== undefined && (
          <p className="notice">This will overwrite the current value of {'{{' + key + '}}'}.</p>
        )}
        {shadowed && (
          <p className="notice">The active environment overrides this collection variable.</p>
        )}
        {match && refresh && (
          <p>Condition values are saved with the request. Keep secrets out of conditions.</p>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
      </div>
      <div className="buttons">
        <small>
          {scope === 'environment' ? 'Stored locally in plaintext' : 'Cleared when you reload'}
        </small>
        <div className="spacer" />
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          className="solid"
          type="submit"
          disabled={invalid || saving || pending || (unavailable && !refresh)}
        >
          {saving
            ? 'Saving…'
            : unavailable && refresh
              ? 'Save rule'
              : pick.rule
                ? 'Update rule'
                : 'Save variable'}
        </button>
      </div>
    </form>,
  )
}
