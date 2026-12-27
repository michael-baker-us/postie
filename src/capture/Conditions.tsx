import { ListFilter, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { readPath } from '../../server/resolveCapture.ts'
import type { Condition, JsonPath, JsonSource, Match } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { fields, needsValue, numeric, operators, pathName } from './captureFields'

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
            <Dropdown
              label="Match conditions"
              value={match.mode}
              options={['all', 'any']}
              change={(key) => change({ ...match, mode: key as Match['mode'] })}
            />
            of the following
            {arrays.length > 1 && (
              <>
                <div className="spacer" /> In
                <Dropdown
                  label="Array to search"
                  value={String(at)}
                  change={(key) => start(Number(key))}
                  options={arrays.map((i) => [String(i), pathName(path.slice(0, i)) || 'Root array'])}
                />
              </>
            )}
          </div>
          {match.conditions.map(({ path, op, value }, i) => {
            const choice = options.get(JSON.stringify(path))!
            return (
              <div className="conditionRow" key={i}>
                <Dropdown
                  label={'Condition field ' + (i + 1)}
                  value={JSON.stringify(path)}
                  options={[...options].map(([key, c]) => [
                    key,
                    pathName(c.path) || (array ? 'Item' : 'Response'),
                  ])}
                  change={(key) => {
                    const selected = options.get(key)!
                    update(i, {
                      path: selected.path,
                      op: selected.bool || selected.values.size ? 'eq' : 'exists',
                      value: selected.bool ? 'true' : '',
                    })
                  }}
                />
                <Dropdown
                  label={'Comparison ' + (i + 1)}
                  value={op}
                  options={Object.entries(operators)}
                  change={(key) => {
                    const op = key as Condition['op']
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
                />
                {!needsValue(op) ? (
                  <span />
                ) : choice.bool && (op === 'eq' || op === 'ne') ? (
                  <Dropdown
                    label={'Condition value ' + (i + 1)}
                    value={value}
                    change={(value) => update(i, { value })}
                    options={['true', 'false']}
                  />
                ) : (
                  <Dropdown
                    label={'Condition value ' + (i + 1)}
                    input={{ placeholder: numeric(op) ? 'Number' : 'Value' }}
                    options={[...choice.values].filter(Boolean)}
                    value={value}
                    change={(value) => update(i, { value })}
                  />
                )}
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
                <Dropdown
                  label="If several match"
                  value={match.pick}
                  change={(key) => change({ ...match, pick: key as Match['pick'] })}
                  options={[
                    ['unique', 'Keep previous value'],
                    ['first', 'Use first match'],
                    ['last', 'Use last match'],
                  ]}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
