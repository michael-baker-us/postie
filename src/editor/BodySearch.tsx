import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  search,
  SearchQuery,
  selectMatches,
  setSearchQuery,
} from '@codemirror/search'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  Regex,
  Search,
  WholeWord,
  X,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { mod } from '../ui/ControlTooltip'

export type PanelState = { dom: HTMLElement; view: EditorView; state: EditorState }

// Use the editor's panel lifecycle so the keyboard shortcut and toolbar button
// open the same search, with native highlighting and scrolling.
export function bodySearch(render: (panel: PanelState | null) => void) {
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

export function BodySearchButton({
  subject,
  onClick,
}: {
  subject: 'request' | 'response'
  onClick: () => void
}) {
  return (
    <button
      className="bodySearchButton"
      data-tip=""
      aria-label={'Search ' + subject}
      aria-keyshortcuts={mod + '+F'}
      onClick={onClick}
    >
      <Search />
    </button>
  )
}

export function BodySearch({
  panel,
  subject,
  capture,
}: {
  panel: PanelState
  subject: 'request' | 'response'
  capture?: (line: number) => void
}) {
  const { dom, view, state } = panel
  const find = useRef<HTMLInputElement>(null)
  const replace = useRef<HTMLInputElement>(null)
  const [replacing, setReplacing] = useState(false)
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
    if (patch.replace !== undefined) {
      view.dispatch({ effects: setSearchQuery.of(next) })
      return
    }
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
      className="bodyFind"
      role="search"
      aria-label={'Search ' + subject + ' body'}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Escape') closeSearchPanel(view)
        else if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
          find.current?.focus()
          find.current?.select()
        } else if (e.key === 'Enter' && e.target === replace.current) {
          if (matches.length) replaceNext(view)
        } else if (
          (e.key === 'Enter' && e.target instanceof HTMLInputElement) ||
          e.key === 'F3' ||
          ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g')
        ) {
          if (matches.length) (e.shiftKey ? findPrevious : findNext)(view)
        } else return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <div className="findInput">
        {state.readOnly ? (
          <Search size={16} />
        ) : (
          <button
            data-tip=""
            aria-label="Toggle replace"
            aria-expanded={replacing}
            onClick={() => setReplacing(!replacing)}
          >
            {replacing ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        )}
        <input
          ref={find}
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
        onClick={() => {
          selectMatches(view)
          if (!state.readOnly) view.focus()
        }}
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
      {replacing && (
        <div className="replaceRow">
          <div className="findInput">
            <input
              ref={replace}
              autoFocus
              aria-label="Replace with"
              placeholder="Replace with"
              value={query.replace}
              onChange={(e) => update({ replace: e.target.value })}
            />
          </div>
          <button disabled={!matches.length} onClick={() => replaceNext(view)}>
            Replace
          </button>
          <button disabled={!matches.length} onClick={() => replaceAll(view)}>
            Replace all
          </button>
        </div>
      )}
    </div>,
    dom,
  )
}
