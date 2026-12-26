import { useMemo, useState } from 'react'
import { ListFilter, Plus, X } from 'lucide-react'
import { readPath } from '../server/resolveCapture.js'
import { fields, needsValue, numeric, operators, pathName } from './captureFields'
import type { Condition, JsonPath, JsonSource, Match } from './model'

type Choice = { path: JsonPath; values: Set<string>; bool: boolean }
function optionsFor(body: unknown, source: JsonSource, at: number) {
  const root = at === -1 ? [body] : readPath(body, source.path.slice(0, at))
  const choices = new Map<string, Choice>()
  // Bound suggestion work on large responses. Matching still considers every item.
  if (Array.isArray(root)) {
    let remaining = 5000
    outer: for (const item of root) {
      for (const {
        source: { path },
        value,
      } of fields(item)) {
        if (--remaining < 0) break outer
        const id = JSON.stringify(path)
        const choice = choices.get(id) ?? { path, values: new Set<string>(), bool: true }
        if (typeof value !== 'object' && choice.values.size < 40 && String(value).length < 160)
          choice.values.add(String(value))
        if (typeof value !== 'boolean') choice.bool = false
        choices.set(id, choice)
      }
    }
  }
  return choices
}

export function incomplete(match?: Match) {
  return match?.conditions.some(
    ({ op, value }) =>
      needsValue(op) && (!value.trim() || (numeric(op) && !Number.isFinite(Number(value)))),
  )
}

export function Conditions({
  body,
  source,
  change,
}: {
  body: unknown
  source: JsonSource
  change: (match?: Match) => void
}) {
  const { path, match } = source
  const arrays = path.flatMap((key, i) => (typeof key === 'number' ? [i] : []))
  const at = match?.at ?? arrays.at(-1) ?? -1
  const [previous, setPrevious] = useState<Match>()
  const choices = useMemo(
    () => (match ? optionsFor(body, source, at) : new Map<string, Choice>()),
    [body, path, at, !!match],
  )
  const options = new Map(choices)
  for (const c of match?.conditions || []) {
    const id = JSON.stringify(c.path)
    if (!options.has(id)) options.set(id, { path: c.path, values: new Set(), bool: false })
  }
  function nextCondition(list: Map<string, Choice>, used: Condition[] = []): Condition {
    const free = [...list.values()].filter(
      (v) => v.values.size && !used.some((c) => JSON.stringify(c.path) === JSON.stringify(v.path)),
    )
    const choice =
      free.find((c) => ['name', 'status', 'type', 'category'].includes(String(c.path.at(-1)))) ?? free[0]
    return choice
      ? { path: choice.path, op: 'eq', value: choice.bool ? 'true' : '' }
      : { path: [], op: 'exists', value: '' }
  }
  function start(at: number) {
    const list = optionsFor(body, source, at)
    change({ at, mode: 'all', pick: 'unique', conditions: [nextCondition(list)] })
  }
  function update(i: number, patch: Partial<Condition>) {
    if (match)
      change({
        ...match,
        conditions: match.conditions.map((c, n) => (n === i ? { ...c, ...patch } : c)),
      })
  }
  function disable() {
    setPrevious(match)
    change()
  }
  const array = at !== -1
  return (
    <div className="conditions">
      <div className="captureMode">
        <strong>{arrays.length ? 'Find item by' : 'Save when'}</strong>
        <div className="segmented">
          <button
            type="button"
            className={!match ? 'chosen' : ''}
            aria-pressed={!match}
            onClick={() => match && disable()}
          >
            {arrays.length ? 'Position [' + path[arrays.at(-1)!] + ']' : 'Always'}
          </button>
          <button
            type="button"
            className={match ? 'chosen' : ''}
            aria-pressed={!!match}
            onClick={() => !match && (previous ? change(previous) : start(at))}
          >
            <ListFilter size={14} /> Conditions
          </button>
        </div>
      </div>
      {!match && arrays.length > 0 && <p>Use conditions to find the same item if the order changes.</p>}
      {match && (
        <div className="conditionBox">
          <div className="conditionTop">
            Match
            <select
              aria-label="Match conditions"
              value={match.mode}
              onChange={(e) => change({ ...match, mode: e.target.value as Match['mode'] })}
            >
              <option value="all">all</option>
              <option value="any">any</option>
            </select>
            of the following
            {arrays.length > 1 && (
              <>
                <div className="spacer" /> In
                <select
                  aria-label="Array to search"
                  value={at}
                  onChange={(e) => start(Number(e.target.value))}
                >
                  {arrays.map((i) => (
                    <option key={i} value={i}>
                      {pathName(path.slice(0, i)) || 'Root array'}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          {match.conditions.map(({ path, op, value }, i) => {
            const choice = options.get(JSON.stringify(path))!
            const id = 'conditionValues' + i
            return (
              <div className="conditionRow" key={i}>
                <select
                  aria-label={'Condition field ' + (i + 1)}
                  value={JSON.stringify(path)}
                  onChange={(e) => {
                    const selected = options.get(e.target.value)!
                    update(i, {
                      path: selected.path,
                      op: selected.bool || selected.values.size ? 'eq' : 'exists',
                      value: selected.bool ? 'true' : '',
                    })
                  }}
                >
                  {[...options].map(([key, c]) => (
                    <option value={key} key={key}>
                      {pathName(c.path) || (array ? 'Item' : 'Response')}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={'Comparison ' + (i + 1)}
                  value={op}
                  onChange={(e) => {
                    const op = e.target.value as Condition['op']
                    const boolean = choice.bool && (op === 'eq' || op === 'ne')
                    update(i, {
                      op,
                      value: boolean
                        ? value === 'false'
                          ? 'false'
                          : 'true'
                        : needsValue(op)
                          ? value
                          : '',
                    })
                  }}
                >
                  {Object.entries(operators).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                {!needsValue(op) ? (
                  <span />
                ) : choice.bool && (op === 'eq' || op === 'ne') ? (
                  <select
                    aria-label={'Condition value ' + (i + 1)}
                    value={value}
                    onChange={(e) => update(i, { value: e.target.value })}
                  >
                    <option value="true">true</option>
                    <option value="false">false</option>
                  </select>
                ) : (
                  <input
                    aria-label={'Condition value ' + (i + 1)}
                    placeholder={numeric(op) ? 'Number' : 'Value'}
                    list={id}
                    value={value}
                    onChange={(e) => update(i, { value: e.target.value })}
                  />
                )}
                <datalist id={id}>
                  {[...choice.values].map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
                <button
                  type="button"
                  data-tip=""
                  aria-label={'Remove condition ' + (i + 1)}
                  onClick={() =>
                    match.conditions.length === 1
                      ? disable()
                      : change({ ...match, conditions: match.conditions.filter((_, n) => n !== i) })
                  }
                >
                  <X size={14} />
                </button>
              </div>
            )
          })}
          <div className="conditionBottom">
            <button
              type="button"
              className="blue"
              onClick={() =>
                change({
                  ...match,
                  conditions: [...match.conditions, nextCondition(choices, match.conditions)],
                })
              }
            >
              <Plus size={14} />
              Add condition
            </button>
            {array && (
              <>
                <div className="spacer" /> If several match
                <select
                  aria-label="If several match"
                  value={match.pick}
                  onChange={(e) => change({ ...match, pick: e.target.value as Match['pick'] })}
                >
                  <option value="unique">Keep previous value</option>
                  <option value="first">Use first match</option>
                  <option value="last">Use last match</option>
                </select>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
