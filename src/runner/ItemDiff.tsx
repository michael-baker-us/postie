import { MergeView, unifiedMergeView } from '@codemirror/merge'
import { EditorState } from '@codemirror/state'
import { EditorView, lineNumbers } from '@codemirror/view'
import type { Change, ComparableRun } from './changes'
import { comparisonText, type RunSource, type SourceReader } from './comparisonText'
import { useEffect, useState, useMemo, useLayoutEffect, useRef } from 'react'

type Props = {
  before: string
  after: string
  split: boolean
}

// Keep the comparison read-only in both modes, including CodeMirror's own merge controls.
function DiffEditor({ before, after, split }: Props) {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const parent = host.current!
    const extensions = (label: string) => [
      EditorState.readOnly.of(true),
      EditorView.editable.of(false),
      EditorView.lineWrapping,
      lineNumbers(),
      EditorView.contentAttributes.of({ 'aria-label': label, tabindex: '0' }),
    ]
    const options = { collapseUnchanged: { margin: 4, minSize: 6 } }
    const editor = split
      ? new MergeView({
          parent,
          ...options,
          a: { doc: before, extensions: extensions('Before') },
          b: { doc: after, extensions: extensions('After') },
        })
      : new EditorView({
          parent,
          doc: after,
          extensions: [
            ...extensions('Unified diff'),
            unifiedMergeView({ ...options, original: before, mergeControls: false }),
          ],
        })
    return () => editor.destroy()
  }, [before, after, split])

  return <div className="code diffEditor" ref={host} />
}

export function ItemDiff({
  change,
  previous,
  current,
  split,
  readSources,
}: {
  change: Change
  previous: ComparableRun
  current: ComparableRun
  split: boolean
  readSources: SourceReader
}) {
  const [sources, setSources] = useState<Record<string, RunSource>>()
  const id = change.item.id
  // A change of item or run pair mounts a fresh view. A slower previous Git
  // lookup must never populate the newly selected comparison.
  useEffect(() => {
    let cancelled = false
    const versions = [change.before && previous.version, change.after && current.version].filter(
      (v): v is string => !!v,
    )
    readSources(id, versions)
      .catch(() => ({}))
      .then((value) => {
        if (!cancelled) setSources(value)
      })
    return () => {
      cancelled = true
    }
  }, [])
  const text = useMemo(
    () => sources && comparisonText(previous, current, id, change.fields, sources),
    [sources, previous, current, id, change],
  )
  function origin(run: ComparableRun) {
    if (!text?.source) return ''
    const source = sources?.[run.version ?? '']
    if (!source) return ''
    return source.commit ? 'Git ' + source.commit : 'Session'
  }
  return (
    <section className="itemDiff" aria-label="Item comparison">
      <div className={'diffTitles' + (split ? '' : ' unified')}>
        <div className="diffOld">
          <b>− #{previous.number}</b>
          <span>{change.before ?? 'Not present'}</span>
          <small>{origin(previous)}</small>
        </div>
        <div className="diffNew">
          <b>+ #{current.number}</b>
          <span>{change.after ?? 'Not present'}</span>
          <small>{origin(current)}</small>
        </div>
      </div>
      {!text ? (
        <div className="empty">Looking up request versions…</div>
      ) : (
        <>
          <DiffEditor before={text.before} after={text.after} split={split} />
          <div className="diffNote">
            {text.source
              ? 'Request definitions at run time. Common credentials are masked. Check for secrets before sharing.'
              : 'Showing recorded fields. Full text was masked or unavailable in this session and local Git history.'}
          </div>
        </>
      )}
    </section>
  )
}
