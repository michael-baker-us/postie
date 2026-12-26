import { Search, X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Info } from '../model'
import { Method } from '../ui/Method'

export function SearchBox({ items, open }: { items: Info[]; open: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const term = query.trim().toLowerCase()
  const matches = items.filter(({ node }) =>
    (node.name + ' ' + (node.request?.url || '')).toLowerCase().includes(term),
  )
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
          aria-label="Search Postie"
          aria-expanded="true"
          aria-controls="postie-results"
          aria-activedescendant={matches[index] ? 'result-' + index : undefined}
          placeholder="Search requests, folders and environments"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setIndex(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !matches.length) return
            if (event.key === 'Enter') open(matches[index].node.id)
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
        {matches.map(({ node, parents }, i) => (
          <button
            className="found"
            key={node.id}
            id={'result-' + i}
            role="option"
            aria-selected={index === i}
            tabIndex={-1}
            onClick={() => open(node.id)}
          >
            <Method entry={node} collection={!parents.length} />
            <span>{node.name}</span>
            <small>{parents.map((p) => p.name).join(' / ')}</small>
          </button>
        ))}
        {!matches.length && <p role="status">No results found.</p>}
      </div>
    </>
  )
}
