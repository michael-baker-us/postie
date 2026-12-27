import { cmd, mod } from './ControlTooltip'
import { Search, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type Props<T> = {
  items: T[]
  label: string
  placeholder: string
  search: (item: T) => string
  select: (item: T) => void
  render: (item: T) => ReactNode
  group?: (item: T) => string
}

export function SearchList<T>({ items, label, placeholder, search, select, render, group }: Props<T>) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const results = useRef<HTMLDivElement>(null)
  const term = query.trim().toLowerCase()
  const matches = items.filter((item) => search(item).toLowerCase().includes(term))
  useLayoutEffect(() => {
    results.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])
  return (
    <>
      <SearchInput
        items={matches}
        index={index}
        setIndex={setIndex}
        query={query}
        setQuery={(value) => {
          setQuery(value)
          setIndex(0)
        }}
        label={label}
        placeholder={placeholder}
        select={select}
      />
      <div
        className="scroll"
        ref={results}
        id="postie-results"
        role="listbox"
        aria-label="Search results"
      >
        {matches.map((item, i) => (
          <div key={i} role="presentation">
            {group && (!i || group(matches[i - 1]) !== group(item)) && (
              <div className="searchGroup">{group(item)}</div>
            )}
            <button
              className="found"
              id={'result-' + i}
              role="option"
              aria-selected={index === i}
              tabIndex={-1}
              onClick={() => select(item)}
            >
              {render(item)}
            </button>
          </div>
        ))}
        {!matches.length && <p role="status">No results found.</p>}
      </div>
    </>
  )
}

export function SearchInput<T>({
  items,
  index,
  setIndex,
  query,
  setQuery,
  label,
  placeholder,
  select,
  header,
}: Pick<Props<T>, 'items' | 'label' | 'placeholder' | 'select'> & {
  header?: { open: boolean; show: () => void; close: () => void; disabled: boolean }
  index: number
  setIndex: (index: number) => void
  query: string
  setQuery: (query: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const expanded = header?.open ?? true
  return (
    <div className="searchInput">
      <Search size={16} />
      <input
        ref={input}
        autoComplete="off"
        maxLength={1024}
        spellCheck={false}
        type="search"
        role="combobox"
        aria-label={label}
        disabled={header?.disabled}
        onFocus={header?.show}
        aria-keyshortcuts={header ? mod + '+K' : undefined}
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? 'postie-results' : undefined}
        aria-activedescendant={items[index] ? 'result-' + index : undefined}
        placeholder={placeholder}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || !items.length) return
          if (event.key === 'Enter') select(items[index])
          else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setIndex((index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
          }
        }}
      />
      {query && (
        <button
          type="button"
          data-tip=""
          aria-label="Clear search"
          className="clearQuery"
          onClick={() => {
            setQuery('')
            input.current?.focus()
          }}
        >
          <X size={15} />
        </button>
      )}
      {header && expanded ? (
        <button type="button" data-tip="" aria-label="Close search" onClick={header.close}>
          <kbd>Esc</kbd>
        </button>
      ) : (
        <kbd aria-hidden="true">{header ? cmd + ' K' : 'Esc'}</kbd>
      )}
    </div>
  )
}
