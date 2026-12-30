import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { html } from '@codemirror/lang-html'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { xml } from '@codemirror/lang-xml'
import {
  HighlightStyle,
  bracketMatching,
  codeFolding,
  foldGutter,
  foldKeymap,
  syntaxHighlighting,
} from '@codemirror/language'
import { openSearchPanel, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Transaction } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  drawSelection,
  highlightActiveLine,
  keymap,
  lineNumbers,
} from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { BodySearch, bodySearch, type PanelState } from './BodySearch'
import { missing, useVariablePicker } from './Variables'

const colors = HighlightStyle.define([
  { tag: t.propertyName, color: 'var(--property)' },
  { tag: [t.string, t.regexp], color: 'var(--string)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--number)' },
  { tag: t.keyword, color: 'var(--keyword)' },
  { tag: t.function(t.variableName), color: 'var(--function)' },
  { tag: [t.tagName, t.angleBracket], color: 'var(--property)' },
  { tag: t.attributeName, color: 'var(--number)' },
  { tag: t.comment, color: 'var(--muted)', fontStyle: 'italic' },
])
type Props = {
  value: string
  appendRef?: Ref<(script: string) => void>
  language?: string
  change?: (value: string) => void
  wrap?: boolean
  search?: number
  searchSubject?: 'request' | 'response'
  variables?: boolean
  autoFocus?: boolean
  localHistory?: boolean
  captureLine?: number | null
  onLineMenu?: (line: number) => void
}
export function Code({
  value,
  appendRef,
  language,
  change,
  wrap,
  search,
  searchSubject,
  variables,
  autoFocus,
  localHistory,
  captureLine,
  onLineMenu,
}: Props) {
  const picker = useVariablePicker()
  const [panel, setPanel] = useState<PanelState | null>(null)
  const isResponse = searchSubject === 'response'
  const tokens = useRef(new Compartment())
  const captureMark = useRef(new Compartment())
  function suggest(explicit = false) {
    const view = editor.current!
    const { head, empty } = view.state.selection.main
    if (!view.hasFocus || !empty) return picker.close()
    picker.suggest(
      view.state.doc.toString(),
      head,
      (from) => view.coordsAtPos(from),
      (from, to, insert) => {
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + insert.length },
          scrollIntoView: true,
          userEvent: 'input.complete',
        })
      },
      explicit,
    )
  }
  const show = useRef(suggest)
  show.current = suggest
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  useImperativeHandle(
    appendRef,
    () => (script) => {
      const view = editor.current!
      const from = view.state.doc.length
      const insert = (from ? '\n\n' : '') + script
      const anchor = from + insert.length - script.length
      view.dispatch({
        changes: { from, insert },
        selection: { anchor },
        effects: EditorView.scrollIntoView(anchor, { y: 'start' }),
        userEvent: 'input.snippet',
      })
      view.focus()
    },
    [],
  )
  const update = useRef(change)
  update.current = change
  const findPanel = panel?.dom
  useLayoutEffect(() => {
    const box = host.current!
    const panes = box.closest<HTMLElement>('.panes')
    if (!panes || !box.matches('.bodyeditor > .code, .responseContent > .code')) return
    const property = isResponse ? '--response-top' : '--request-top'
    const measure = () => {
      if (!panes.classList.contains('vertical') || !box.getClientRects().length) {
        panes.style.removeProperty(property)
        // On short stacked panes, scroll the toolbar out of the way of the matches.
        if (!isResponse && findPanel?.matches(':focus-within')) {
          box.scrollIntoView({ block: 'nearest' })
          const view = editor.current
          if (view && !view.state.selection.main.empty) view.dispatch({ scrollIntoView: true })
        }
        return
      }
      const controls = box.getBoundingClientRect().top - panes.getBoundingClientRect().top
      const searchHeight = findPanel?.getBoundingClientRect().height ?? 0
      panes.style.setProperty(property, controls + searchHeight + 'px')
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box, { box: 'border-box' })
    observer.observe(panes)
    if (findPanel) observer.observe(findPanel)
    return () => {
      observer.disconnect()
      panes.style.removeProperty(property)
    }
  }, [isResponse, findPanel])
  useLayoutEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: value,
      extensions: [
        lineNumbers(),
        searchSubject
          ? [
              bodySearch(setPanel),
              EditorState.allowMultipleSelections.of(true),
              keymap.of([{ key: 'Ctrl-f', run: openSearchPanel }]),
            ]
          : [],
        tokens.current.of([]),
        captureMark.current.of([]),
        codeFolding({
          placeholderDOM(_view, unfold) {
            const node = document.createElement('span')
            node.className = 'cm-foldPlaceholder'
            node.textContent = '…'
            node.dataset.tip = 'Unfold line'
            node.setAttribute('aria-label', 'Unfold line')
            node.onclick = unfold
            return node
          },
        }),
        foldGutter({
          markerDOM(open) {
            const node = document.createElement('span')
            node.dataset.tip = open ? 'Fold line' : 'Unfold line'
            node.className = 'fold ' + (open ? '' : 'closed')
            return node
          },
        }),
        syntaxHighlighting(colors),
        drawSelection(),
        bracketMatching(),
        keymap.of([...searchKeymap, ...defaultKeymap, ...foldKeymap, indentWithTab]),
        localHistory ? [history(), keymap.of(historyKeymap)] : [],
        language === 'json'
          ? json()
          : language === 'javascript'
            ? javascript()
            : language === 'xml'
              ? xml()
              : language === 'html'
                ? html()
                : [],
        wrap ? EditorView.lineWrapping : [],
        change
          ? [
              highlightActiveLine(),
              EditorView.updateListener.of((u) => {
                if (u.docChanged && !u.transactions.some((tr) => tr.isUserEvent('postie.sync')))
                  update.current?.(u.state.doc.toString())
                if (
                  variables &&
                  u.docChanged &&
                  u.transactions.some((tr) => tr.isUserEvent('input') || tr.isUserEvent('delete')) &&
                  !u.transactions.some((tr) => tr.isUserEvent('input.complete'))
                ) {
                  queueMicrotask(() => {
                    if (editor.current === u.view) show.current()
                  })
                }
              }),
            ]
          : [
              EditorState.readOnly.of(true),
              EditorView.editable.of(false),
              EditorView.contentAttributes.of({ tabindex: '0' }),
            ],
      ],
    })
    editor.current = view
    if (autoFocus) view.focus()
    return () => {
      editor.current = null
      view.destroy()
    }
  }, [language, wrap, !!change, variables, autoFocus, searchSubject, localHistory])
  useLayoutEffect(() => {
    if (!variables) return
    const matcher = new MatchDecorator({
      regexp: /\{\{([^{}\n]+)\}\}/g,
      decoration: ([, name]) =>
        Decoration.mark({
          class: missing(picker.byName.get(name)) ? 'variable-token unresolved' : 'variable-token',
          attributes: { 'data-variable': name },
        }),
    })
    const marks = ViewPlugin.fromClass(
      class {
        decorations
        constructor(view: EditorView) {
          this.decorations = matcher.createDeco(view)
        }
        update(u: import('@codemirror/view').ViewUpdate) {
          this.decorations = matcher.updateDeco(u, this.decorations)
        }
      },
      { decorations: (plugin) => plugin.decorations },
    )
    editor.current!.dispatch({ effects: tokens.current.reconfigure(marks) })
  }, [variables, picker.byName, language, wrap])
  useLayoutEffect(() => {
    const view = editor.current!
    if (view.state.doc.toString() !== value)
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: Transaction.addToHistory.of(false),
        userEvent: 'postie.sync',
      })
  }, [value])
  // A null line means the picker is open without a current match. Keep the
  // original scroll position until the panel closes, even across empty filters.
  const capturing = captureLine !== undefined
  useLayoutEffect(() => {
    if (!capturing) return
    const view = editor.current!
    const restore = view.scrollSnapshot()
    return () => {
      if (editor.current === view)
        view.dispatch({ effects: [captureMark.current.reconfigure([]), restore] })
    }
  }, [capturing, language, wrap])
  useLayoutEffect(() => {
    if (captureLine === undefined) return
    const view = editor.current!
    const doc = view.state.doc
    const line = captureLine && captureLine <= doc.lines ? doc.line(captureLine) : undefined
    const marks = line
      ? Decoration.set([Decoration.line({ class: 'captureLine' }).range(line.from)])
      : Decoration.none
    view.dispatch({
      effects: [
        captureMark.current.reconfigure(EditorView.decorations.of(marks)),
        ...(line ? [EditorView.scrollIntoView(line.from, { y: 'nearest' })] : []),
      ],
    })
  }, [captureLine, value, language, wrap])
  // The default gutter fits three digits. Keep both payloads aligned when
  // CodeMirror needs extra space for a larger document on either side.
  useLayoutEffect(() => {
    const lines = editor.current!.state.doc.lines
    const box = host.current!
    if (lines < 1000 || !box.matches('.bodyeditor > .code, .responseContent > .code')) return
    const panes = box.closest<HTMLElement>('.panes')
    if (!panes) return
    const property = isResponse ? '--response-digits' : '--request-digits'
    panes.style.setProperty(property, String(lines).length + 'ch')
    return () => {
      panes.style.removeProperty(property)
    }
  }, [value, isResponse])
  useLayoutEffect(() => {
    if (search) openSearchPanel(editor.current!)
  }, [search])
  return (
    <>
      <div
        ref={host}
        className="code"
        {...(variables ? picker.aria : {})}
        onBlur={picker.close}
        onPointerDown={picker.close}
        onContextMenu={
          onLineMenu
            ? (event) => {
                const view = editor.current
                if (
                  !view ||
                  !view.contentDOM.contains(event.target as Node) ||
                  !window.getSelection()?.isCollapsed
                )
                  return
                const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
                if (pos == null) return
                event.preventDefault()
                onLineMenu(view.state.doc.lineAt(pos).number)
              }
            : undefined
        }
        onMouseMove={
          variables ? (e) => picker.hover((e.target as Element).closest('[data-variable]')) : undefined
        }
        onMouseLeave={() => picker.hover(null)}
        onKeyDownCapture={variables ? (e) => picker.keydown(e, () => suggest(true)) : undefined}
      />
      {panel && searchSubject && (
        <BodySearch panel={panel} subject={searchSubject} capture={onLineMenu} />
      )}
      {picker.menu}
    </>
  )
}
