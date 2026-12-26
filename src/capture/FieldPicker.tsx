import {
  ArrowRight,
  Braces,
  Brackets,
  ChevronRight,
  Hash,
  Search,
  SearchX,
  ToggleLeft,
  Type,
  X,
} from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Code } from '../editor/Code'
import type { JsonSource } from '../model'
import { Dropdown } from '../ui/Dropdown'
import { fields, pathName, sourceName, type Field } from './captureFields'

function preview(value: unknown) {
  if (Array.isArray(value)) return value.length + (value.length === 1 ? ' item' : ' items')
  if (value && typeof value === 'object') {
    for (const k of ['name', 'title', 'label', 'email', 'id']) {
      const v = (value as Record<string, unknown>)[k]
      if (typeof v === 'number' || typeof v === 'string') return String(v)
    }
    return Object.keys(value).length + ' fields'
  }
  return String(value) || '""'
}

function highlight(value: string, term: string) {
  const at = term ? value.toLowerCase().indexOf(term) : -1
  const from = Math.max(0, at - 12)
  if (at < 0) return value.slice(0, 180)
  return (
    <>
      {from > 0 && '…'}
      {value.slice(from, at)}
      <mark>{value.slice(at, at + term.length)}</mark>
      {value.slice(at + term.length, at + term.length + 120)}
    </>
  )
}

function FieldPreview({ field, choose }: { field?: Field; choose: (source: JsonSource) => void }) {
  const panel = useRef<HTMLElement>(null)
  const [visible, setVisible] = useState(false)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setVisible(entry.contentRect.width > 0))
    observer.observe(panel.current!)
    return () => observer.disconnect()
  }, [])
  const value = useMemo(() => {
    if (!visible || !field) return ''
    // Limit the read-only preview. Saving always uses the original value.
    return JSON.stringify(field.value, null, 2).slice(0, 12001)
  }, [field, visible])
  return (
    <section ref={panel} className="fieldPreview" aria-label="Value preview">
      <div className="captureSectionHead">
        <strong>Value preview</strong>
        {value.length > 12000 && <small>First 12,000 characters</small>}
      </div>
      {field ? (
        <>
          <div className="sourceLine">
            <code>{sourceName(field.source)}</code>
          </div>
          {visible && <Code language="json" wrap value={value.slice(0, 12000)} />}
          <div className="buttons">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> Navigate
            </span>
            <button className="solid" onClick={() => choose(field.source)}>
              Use this field <ArrowRight size={15} />
            </button>
          </div>
        </>
      ) : (
        <p>Try a different search or field type.</p>
      )}
    </section>
  )
}

export function FieldPicker({
  body,
  choose,
  selected,
  resolvedPath,
  highlightLine,
}: {
  body: unknown
  choose: (source: JsonSource) => void
  selected?: JsonSource
  resolvedPath?: string
  highlightLine: (line?: number) => void
}) {
  const [query, search] = useState('')
  const [filter, setFilter] = useState('all')
  const [limit, setLimit] = useState(60)
  const [active, select] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const hover = useRef<number>(0)
  useLayoutEffect(() => () => window.clearTimeout(hover.current), [selected, query, filter])
  const term = query.trim().toLowerCase()
  const choices = useMemo(() => {
    const rows: (Field & { label: string; sample: string; type: string })[] = []
    for (const item of fields(body)) {
      const type = Array.isArray(item.value) ? 'array' : typeof item.value
      if (filter !== 'all' && type !== filter) continue
      const label = sourceName(item.source)
      const sample = preview(item.value)
      if (
        term &&
        !label.toLowerCase().includes(term) &&
        (typeof item.value === 'object' || !sample.toLowerCase().includes(term))
      )
        continue
      rows.push({ ...item, label, sample, type })
      if (rows.length > limit) break
    }
    return rows
  }, [body, term, filter, limit])
  function reset(value: string, type: string) {
    search(value)
    setFilter(type)
    setLimit(60)
    select(0)
    list.current?.scrollTo(0, 0)
    input.current?.focus()
  }
  const count = Math.min(choices.length, limit)
  const selectedPath =
    selected?.match && selected.match.at >= 0
      ? resolvedPath
      : selected && (pathName(selected.path) || 'JSON body')
  // A right-click or a conditional match can point outside the filtered results.
  const line = useMemo(() => {
    if (!selected) return choices[active]?.line === 1 && !term ? undefined : choices[active]?.line
    if (!selectedPath) return
    const row = choices.find((item) => item.label === selectedPath)
    if (row) return row.line
    for (const item of fields(body)) {
      if (sourceName(item.source) === selectedPath) return item.line
    }
  }, [body, choices, active, term, selectedPath, !!selected])
  useLayoutEffect(() => highlightLine(line), [line, highlightLine])
  useLayoutEffect(() => {
    if (!selected) {
      input.current?.focus()
      input.current?.select()
    }
  }, [!!selected])
  return (
    <>
      <div className="capture fieldPicker">
        <div className="captureSectionHead">
          <strong>Response fields</strong>
          <span aria-live="polite">
            {count}
            {choices.length > limit && '+'} {count === 1 ? 'field' : 'fields'}
          </span>
        </div>
        <div className="pickerTools">
          <div className="pickerSearch">
            <Search size={16} />
            <input
              ref={input}
              aria-label="Find response field"
              placeholder="Search by field, path or value"
              value={query}
              onChange={(e) => reset(e.target.value, filter)}
              onKeyDown={(e) => {
                window.clearTimeout(hover.current)
                if (!count) return
                if (e.key === 'Enter') {
                  e.preventDefault()
                  choose(choices[active].source)
                }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  const next = (active + (e.key === 'ArrowDown' ? 1 : -1) + count) % count
                  select(next)
                  list.current?.children[next]?.scrollIntoView({ block: 'nearest' })
                }
              }}
            />
            {query && (
              <button data-tip="" aria-label="Clear search" onClick={() => reset('', filter)}>
                <X size={14} />
              </button>
            )}
          </div>
          <Dropdown
            label="Filter by type"
            value={filter}
            change={(type) => reset(query, type)}
            options={[
              ['all', 'All types'],
              ['string', 'Text'],
              ['number', 'Numbers'],
              ['boolean', 'Booleans'],
              ['array', 'Arrays'],
              ['object', 'Objects'],
            ]}
          />
        </div>
        <div className="fieldHead">
          <span>Response field</span>
          <span>Current value</span>
          <span className="typeColumn">Type</span>
        </div>
        <div className="fieldList" ref={list}>
          {choices.slice(0, limit).map(({ line, label, sample, type, source }, i) => {
            const Icon =
              type === 'array'
                ? Brackets
                : type === 'object'
                  ? Braces
                  : type === 'number'
                    ? Hash
                    : type === 'boolean'
                      ? ToggleLeft
                      : Type
            const split = term ? 0 : Math.max(0, label.lastIndexOf('.') + 1)
            return (
              <button
                key={line}
                className={i === active ? 'fieldActive' : ''}
                aria-label={label + ' ' + sample.slice(0, 100)}
                onPointerEnter={(event) => {
                  // Crossing other rows on the way to the preview shouldn't change the value.
                  if (!selected && event.pointerType === 'mouse' && i !== active)
                    hover.current = window.setTimeout(() => select(i), 160)
                }}
                onPointerLeave={() => window.clearTimeout(hover.current)}
                onFocus={() => select(i)}
                onClick={() => {
                  select(i)
                  choose(source)
                }}
              >
                <span className="fieldPath" data-tip={label}>
                  <span className={'fieldType kind-' + type} data-tip={type}>
                    <Icon size={14} />
                  </span>
                  <span>
                    <small>{label.slice(0, split)}</small>
                    {highlight(label.slice(split), term)}
                  </span>
                </span>
                <span className={'fieldValue kind-' + type}>{highlight(sample, term)}</span>
                <span className="typeColumn">
                  <span className={'typePill kind-' + type}>{type}</span>
                </span>
                <ChevronRight size={16} />
              </button>
            )
          })}
          {choices.length > limit && (
            <button className="blue" onClick={() => setLimit(limit + 60)}>
              Show more fields
            </button>
          )}
          {!count && (
            <div className="noFields">
              <SearchX size={24} />
              <strong>No matching fields</strong>
              <button className="blue" onClick={() => reset('', 'all')}>
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>
      {!selected && <FieldPreview field={choices[active]} choose={choose} />}
    </>
  )
}
