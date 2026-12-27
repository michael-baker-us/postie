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
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const term = query.trim().toLowerCase()
  const matches = items.filter((item) => search(item).toLowerCase().includes(term))
  useLayoutEffect(() => {
    results.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])
  return (
    <>
      <div className="searchInput">
        <Search size={16} />
        <input
          ref={input}
          autoComplete="off"
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded="true"
          aria-controls="postie-results"
          aria-activedescendant={matches[index] ? 'result-' + index : undefined}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setIndex(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !matches.length) return
            if (event.key === 'Enter') select(matches[index])
            else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setIndex((index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length)
            }
          }}
        />
        {query && (
          <button
            type="button"
            data-tip=""
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              setIndex(0)
              input.current?.focus()
            }}
          >
            <X size={15} />
          </button>
        )}
        <kbd>Esc</kbd>
      </div>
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
