import {
  useCallback,
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  useId,
  type ReactNode,
  type KeyboardEvent,
  type InputHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, TriangleAlert } from 'lucide-react'
import { tooltipDelay, useTooltipDismiss } from './ControlTooltip'
import type { Row } from './model'

type Variable = {
  key: string
  scope: 'Environment' | 'Collection' | 'Global' | 'Unresolved'
  value?: string
  secret?: boolean
  description?: string
  overridden?: boolean
}
type Catalog = { enabled: boolean; items: Variable[]; byName: Map<string, Variable> }
const VariableContext = createContext<Catalog>({ enabled: false, items: [], byName: new Map() })

export function VariableProvider({
  enabled,
  environment,
  collection,
  origin,
  dynamic,
  children,
}: {
  enabled: boolean
  environment?: Row[]
  collection?: Row[]
  origin: string
  dynamic: Record<string, string>
  children: ReactNode
}) {
  const catalog = useMemo(() => {
    const byName = new Map<string, Variable>()
    const items: Variable[] = []
    function add(variable: Variable) {
      if (byName.has(variable.key)) variable.overridden = true
      else byName.set(variable.key, variable)
      items.push(variable)
    }
    function scope(rows: Row[] | undefined, scope: Variable['scope']) {
      const active = new Map((rows ?? []).filter((r) => r.key && !r.disabled).map((r) => [r.key, r]))
      for (const r of active.values())
        add({ key: r.key, scope, value: String(r.value ?? ''), secret: r.type === 'secret' || r.secret })
    }
    scope(environment, 'Environment')
    scope(collection, 'Collection')
    add({ key: 'postieOrigin', scope: 'Global', value: origin })
    for (const [key, description] of Object.entries(dynamic)) add({ key, scope: 'Global', description })
    return { enabled, items, byName }
  }, [enabled, environment, collection, origin, dynamic])
  return <VariableContext.Provider value={catalog}>{children}</VariableContext.Provider>
}

export function missing(variable?: Variable) {
  return !variable || variable.value === ''
}

type Anchor = { left: number; top: number; bottom: number }
type Edit = (from: number, to: number, insert: string) => void
type Popup = { rows: Variable[]; anchor: Anchor; choose?: (key: string) => void }
function VariableList({
  popup,
  index,
  select,
  id,
  close,
  keep,
}: {
  popup: Popup
  index: number
  select: (index: number) => void
  id: string
  close: () => void
  keep: () => void
}) {
  const list = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState<Variable>()
  const [held, hold] = useState(false)
  const { rows, anchor, choose } = popup
  useLayoutEffect(() => {
    const menu = list.current!
    const height = menu.offsetHeight
    const above = anchor.bottom + height + 8 > innerHeight && anchor.top > innerHeight - anchor.bottom
    menu.style.top = Math.max(5, above ? anchor.top - height - 3 : anchor.bottom + 3) + 'px'
    menu.style.left = Math.max(5, Math.min(anchor.left, innerWidth - menu.offsetWidth - 8)) + 'px'
    menu.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [popup, index])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => hold(e.ctrlKey || e.metaKey)
    const scroll = (e: Event) => {
      if (!(e.target instanceof HTMLInputElement) && !list.current?.contains(e.target as Node)) close()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
    window.addEventListener('scroll', scroll, true)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('resize', close)
      window.removeEventListener('blur', close)
      window.removeEventListener('scroll', scroll, true)
    }
  }, [close])
  return createPortal(
    <div
      className="variables-popup"
      id={id}
      ref={list}
      role={choose ? 'listbox' : 'tooltip'}
      aria-label="Variables"
      onMouseEnter={keep}
      onMouseDown={(e) => e.preventDefault()}
      onMouseLeave={() => {
        if (!choose) close()
      }}
    >
      {rows.map((v, i) => {
        const masked = v.secret && !held && visible !== v
        return (
          <div
            key={v.scope + v.key + i}
            id={id + '-' + i}
            role={choose ? 'option' : undefined}
            aria-selected={choose ? i === index : undefined}
            aria-label={v.key}
            onMouseMove={() => {
              if (choose && index !== i) select(i)
            }}
            onClick={() => choose?.(v.key)}
          >
            <b className={'scope ' + v.scope} data-tip={choose ? v.scope : undefined}>
              {v.scope === 'Unresolved' ? '!' : v.scope[0]}
            </b>
            <span>{v.key}</span>
            {v.overridden && (
              <span data-tip="Overridden">
                <TriangleAlert size={14} className="POST" aria-label="Overridden" />
              </span>
            )}
            {v.secret && (
              <button
                type="button"
                tabIndex={-1}
                data-tip=""
                aria-label={masked ? 'Show value' : 'Hide value'}
                onClick={(e) => {
                  e.stopPropagation()
                  setVisible(masked ? v : undefined)
                }}
              >
                {masked ? <Eye /> : <EyeOff />}
              </button>
            )}
            {v.value !== undefined && <small>{masked ? '••••••••' : v.value || 'No value'}</small>}
            {!choose && <small>{v.description || v.scope}</small>}
          </div>
        )
      })}
    </div>,
    document.querySelector('.app')!,
  )
}

// Both native fields and the CodeMirror body use the same token range and keyboard handling.
export function useVariablePicker() {
  const { items, byName, enabled } = useContext(VariableContext)
  const [popup, setPopup] = useState<Popup>()
  const [index, select] = useState(0)
  const id = useId()
  const [mark, setMark] = useState<HTMLElement | null>(null)
  const timer = useRef<number>(0)
  const close = useCallback(() => {
    clearTimeout(timer.current)
    setMark(null)
    setPopup(undefined)
  }, [])
  useTooltipDismiss(!!mark || (!!popup && !popup.choose), close)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    close()
  }, [items, close])
  function suggest(
    text: string,
    pos: number,
    anchor: (start: number) => Anchor | null,
    edit: Edit,
    explicit = false,
  ) {
    clearTimeout(timer.current)
    setMark(null)
    const match = /\{\{([^{}\n\r]*)$/.exec(text.slice(0, pos))
    if (!enabled || (!match && !explicit)) return close()
    const from = match?.index ?? pos
    const query = (match?.[1] ?? '').toLowerCase()
    const rows = items.filter((v) => v.key.toLowerCase().includes(query))
    const rank = (v: Variable) =>
      v.key.toLowerCase() === query ? 0 : v.key.toLowerCase().startsWith(query) ? 1 : 2
    rows.sort((a, b) => rank(a) - rank(b))
    if (!rows.length) return close()
    const where = anchor(from)
    if (!where) return close()
    // Replacing inside an existing token must not eat a following URL segment or JSON delimiter.
    const tail = match && /^[^{}\n\r"'/&?=,]*\}\}/.exec(text.slice(pos))
    const to = pos + (tail ? tail[0].length : 0)
    select(0)
    setPopup({
      rows,
      anchor: where,
      choose(key) {
        close()
        edit(from, to, '{{' + key + '}}')
      },
    })
  }
  function keydown(e: KeyboardEvent, manual: () => void) {
    if (e.nativeEvent.isComposing) return false
    if (e.ctrlKey && e.code === 'Space' && enabled) manual()
    else if (!popup) return false
    else if (e.key === 'Escape') close()
    else if (['Meta', 'Control', 'Shift', 'Alt'].includes(e.key)) return false
    else if (!popup.choose || e.metaKey || e.ctrlKey || e.shiftKey) {
      close()
      return false
    } else if (e.key === 'Enter' || e.key === 'Tab') popup.choose(popup.rows[index].key)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
      select((index + (e.key === 'ArrowUp' ? -1 : 1) + popup.rows.length) % popup.rows.length)
    else {
      if (['Home', 'End', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.key)) close()
      return false
    }
    e.preventDefault()
    e.stopPropagation()
    return true
  }
  function hover(next: HTMLElement | null) {
    if (popup?.choose) return
    clearTimeout(timer.current)
    setMark(next)
    // Allow the pointer to cross the gap into the value preview.
    if (!next && popup) timer.current = window.setTimeout(close, 150)
  }
  useEffect(() => {
    const name = mark?.dataset.variable
    if (!mark || !name) return
    const open = window.setTimeout(() => {
      if (!mark.isConnected || mark.dataset.variable !== name) return
      const rows = items.filter((v) => v.key === name)
      if (!rows.length) rows.push({ key: name, scope: 'Unresolved', description: 'Unresolved variable' })
      select(0)
      setPopup({ anchor: mark.getBoundingClientRect(), rows })
    }, tooltipDelay)
    return () => window.clearTimeout(open)
  }, [mark, items])
  return {
    byName,
    suggest,
    keydown,
    close,
    hover,
    aria: {
      'aria-autocomplete': 'list' as const,
      'aria-controls': popup?.choose ? id : undefined,
      'aria-activedescendant': popup?.choose ? id + '-' + index : undefined,
    },
    menu: popup && (
      <VariableList
        popup={popup}
        index={index}
        select={select}
        id={id}
        close={close}
        keep={() => clearTimeout(timer.current)}
      />
    ),
  }
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  change: (s: string) => void
  url?: boolean
  cell?: boolean
}
export function VariableInput({ value, change, url, cell = false, onKeyDown, ...props }: FieldProps) {
  const picker = useVariablePicker()
  const [scroll, setScroll] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (caret.current !== null) {
      input.current?.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  })
  function suggest(el: HTMLInputElement, explicit = false) {
    if (el.selectionStart !== el.selectionEnd) return picker.close()
    const text = el.value
    picker.suggest(
      text,
      el.selectionStart ?? 0,
      (from) => {
        const rect = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        const canvas = document.createElement('canvas').getContext('2d')!
        canvas.font = style.font
        const width = canvas.measureText(text.slice(0, from)).width
        return {
          top: rect.top,
          bottom: rect.bottom,
          left:
            rect.left +
            parseFloat(style.paddingLeft) +
            Math.min(rect.width - 22, Math.max(0, width - el.scrollLeft)),
        }
      },
      (from, to, insert) => {
        caret.current = from + insert.length
        change(text.slice(0, from) + insert + text.slice(to))
      },
      explicit,
    )
  }
  const overlay = url || (cell && props.type !== 'password')
  const field = (
    <>
      {overlay && (
        <div aria-hidden style={{ transform: 'translateX(-' + scroll + 'px)' }}>
          {String(value)
            .split(/(\{\{[^{}]+\}\})/g)
            .map((s, i) => {
              if (i % 2 === 0) return s
              const name = s.slice(2, -2)
              return (
                <mark
                  key={i}
                  data-variable={name}
                  className={missing(picker.byName.get(name)) ? 'unresolved' : ''}
                >
                  {s}
                </mark>
              )
            })}
        </div>
      )}
      <input
        {...props}
        {...picker.aria}
        ref={input}
        value={value}
        autoComplete="off"
        onScroll={overlay ? (e) => setScroll(e.currentTarget.scrollLeft) : undefined}
        onMouseMove={
          overlay
            ? (e) =>
                picker.hover(
                  document
                    .elementsFromPoint(e.clientX, e.clientY)
                    .find(
                      (el) => el instanceof HTMLElement && el.dataset.variable,
                    ) as HTMLElement | null,
                )
            : undefined
        }
        onMouseLeave={() => picker.hover(null)}
        onChange={(e) => {
          change(e.target.value)
          suggest(e.currentTarget)
        }}
        onKeyDown={(e) => {
          if (!picker.keydown(e, () => suggest(e.currentTarget, true))) onKeyDown?.(e)
        }}
        onBlur={picker.close}
        onPointerDown={picker.close}
      />
      {picker.menu}
    </>
  )
  return cell && overlay ? <div className="variable-cell">{field}</div> : field
}
