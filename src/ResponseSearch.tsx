import { useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown,
  ArrowUp,
  CaseSensitive,
  Regex,
  Search,
  BookmarkPlus,
  WholeWord,
  X,
} from 'lucide-react'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  search,
  SearchQuery,
  selectMatches,
  setSearchQuery,
} from '@codemirror/search'

export type PanelState = { dom: HTMLElement; view: EditorView; state: EditorState }

// Use the editor's panel lifecycle so the keyboard shortcut and toolbar button
// open the same search, with native highlighting and scrolling.
export function responseSearch(render: (panel: PanelState | null) => void) {
  return search({
    top: true,
    createPanel(view) {
      const dom = document.createElement('div')
      const sync = () => render({ dom, view, state: view.state })
      return {
        dom,
        top: true,
        mount: sync,
        update(update) {
          if (
            update.docChanged ||
            update.selectionSet ||
            getSearchQuery(update.startState) !== getSearchQuery(update.state)
          )
            sync()
        },
        destroy: () => render(null),
      }
    },
  })
}

const flags = [
  ['caseSensitive', 'Match case', CaseSensitive],
  ['wholeWord', 'Whole words', WholeWord],
  ['regexp', 'Regular expression', Regex],
] as const

export function ResponseSearch({
  panel,
  subject = 'response',
  capture,
}: {
  panel: PanelState
  subject?: 'request' | 'response'
  capture?: (line: number) => void
}) {
  const { dom, view, state } = panel
  const query = getSearchQuery(state)
  const matches = useMemo(() => {
    const ranges = []
    if (query.valid) {
      const cursor = query.getCursor(state)
      for (let n = cursor.next(); !n.done && ranges.length <= 10000; n = cursor.next())
        ranges.push(n.value)
    }
    return ranges
  }, [query, state.doc])
  const selection = state.selection.main
  const current = matches.findIndex((m) => m.from === selection.from && m.to === selection.to)
  const total = matches.length > 10000 ? '10,000+' : String(matches.length)
  const status = !query.valid
    ? 'Invalid pattern'
    : !matches.length
      ? 'No matches'
      : current < 0
        ? total + (total === '1' ? ' match' : ' matches')
        : current + 1 + ' of ' + total
  function update(patch: Partial<SearchQuery>) {
    const next = new SearchQuery({ ...query, ...patch })
    const result = next.valid ? next.getCursor(state).next() : undefined
    const first = result && !result.done ? result.value : undefined
    view.dispatch({
      effects: setSearchQuery.of(next),
      selection: first ? { anchor: first.from, head: first.to } : { anchor: selection.from },
      scrollIntoView: !!first,
    })
  }
  return createPortal(
    <div
      className="responseFind"
      role="search"
      aria-label={'Search ' + subject + ' body'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') closeSearchPanel(view)
        else if (
          (e.key === 'Enter' && e.target instanceof HTMLInputElement) ||
          e.key === 'F3' ||
          ((e.ctrlKey || e.metaKey) && e.key === 'g')
        ) {
          if (matches.length) (e.shiftKey ? findPrevious : findNext)(view)
        } else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="findInput">
        <Search size={16} />
        <input
          autoFocus
          main-field="true"
          value={query.search}
          aria-label={'Find in ' + subject}
          placeholder={'Find in ' + subject}
          onFocus={(e) => e.target.select()}
          onChange={(e) => update({ search: e.target.value })}
        />
        {flags.map(([flag, label, Icon]) => (
          <button
            key={flag}
            data-tip=""
            aria-label={label}
            aria-pressed={query[flag]}
            onClick={() => update({ [flag]: !query[flag] })}
          >
            <Icon size={17} />
          </button>
        ))}
      </div>
      <span className="findCount" aria-live="polite">
        {query.search && status}
      </span>
      <button
        data-tip=""
        aria-label="Previous match"
        aria-keyshortcuts="Shift+Enter"
        disabled={!matches.length}
        onClick={() => findPrevious(view)}
      >
        <ArrowUp size={16} />
      </button>
      <button
        data-tip=""
        aria-label="Next match"
        aria-keyshortcuts="Enter"
        disabled={!matches.length}
        onClick={() => findNext(view)}
      >
        <ArrowDown size={16} />
      </button>
      <button
        data-tip={
          matches.length > 1000 ? 'Select all supports up to 1,000 matches' : 'Select all matches'
        }
        disabled={!matches.length || matches.length > 1000}
        onClick={() => selectMatches(view)}
      >
        All
      </button>
      {capture && (
        <button
          className="blue"
          data-tip=""
          aria-label="Capture matching field as a variable"
          disabled={current < 0 || state.selection.ranges.length !== 1}
          onClick={() => capture(state.doc.lineAt(selection.from).number)}
        >
          <BookmarkPlus size={17} />
        </button>
      )}
      <button
        data-tip=""
        aria-label="Close search"
        aria-keyshortcuts="Escape"
        onClick={() => closeSearchPanel(view)}
      >
        <X size={17} />
      </button>
    </div>,
    dom,
  )
}
