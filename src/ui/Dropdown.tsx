import { Check, ChevronDown } from 'lucide-react'
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import type { Info } from '../model'

export function folderOption({ node, parents }: Info): [string, string] {
  return [node.id, [...parents, node].map((n) => n.name).join(' / ')]
}

type Props = {
  label: string
  value: string
  options: (string | [value: string, label: string])[]
  change: (value: string) => void
  children?: ReactNode
  input?: ComponentPropsWithRef<'input'>
}

export function Dropdown({ label, value, options, change, children, input }: Props) {
  const id = useId()
  const host = useRef<HTMLSpanElement>(null)
  const menu = useRef<HTMLSpanElement>(null)
  const prefix = useRef({ text: '', time: 0 })
  // With editable suggestions, typing alone shouldn't commit a suggestion on Enter.
  const [active, setActive] = useState<number | null>(null)
  const [filtering, setFiltering] = useState(false)
  const filter = filtering ? value.toLowerCase() : ''
  const items = options.map((opt): [string, string] => (typeof opt === 'string' ? [opt, opt] : opt))
  const visible = filter ? items.filter(([, name]) => name.toLowerCase().includes(filter)) : items
  const selected = items.findIndex(([key]) => key === value)
  const exact = filtering && visible.length === 1 && visible[0][0] === value
  const open = active !== null && visible.length > 0 && !exact
  const highlighted = open && active >= 0 && active < visible.length

  function close() {
    setActive(null)
    setFiltering(false)
    prefix.current.text = ''
  }
  function choose(key: string) {
    close()
    if (key !== value) change(key)
  }

  useLayoutEffect(() => {
    if (!open) return
    const anchor = host.current!
    const panel = menu.current!
    // The top layer escapes overflow clipping in panes, tables and scrollable dialogs.
    panel.showPopover()
    function place() {
      const rect = anchor.getBoundingClientRect()
      const below = innerHeight - rect.bottom - 12
      const above = rect.top - 12
      const up = below < Math.min(panel.scrollHeight + 2, 300) && above > below
      panel.style.minWidth = Math.min(rect.width, innerWidth - 16) + 'px'
      panel.style.maxHeight = Math.min(300, Math.max(0, up ? above : below)) + 'px'
      panel.style.left = Math.max(8, Math.min(rect.left, innerWidth - panel.offsetWidth - 8)) + 'px'
      panel.style.top = (up ? rect.top - panel.offsetHeight - 4 : rect.bottom + 4) + 'px'
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(anchor)
    observer.observe(panel)
    const controller = new AbortController()
    const events = { capture: true, signal: controller.signal }
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!anchor.contains(e.target as Node)) close()
      },
      events,
    )
    document.addEventListener(
      'scroll',
      (e) => {
        if (e.target !== panel) place()
      },
      events,
    )
    window.addEventListener('resize', place, events)
    return () => {
      controller.abort()
      observer.disconnect()
    }
  }, [open])

  useLayoutEffect(() => {
    if (highlighted) menu.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [highlighted, active])

  function keyDown(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing || e.metaKey || e.ctrlKey || !items.length) return
    const last = visible.length - 1
    if (e.key === 'Escape' && open) close()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const down = e.key === 'ArrowDown'
      if (!open && input) {
        setFiltering(false)
        setActive(down ? 0 : items.length - 1)
      } else if (!open && selected >= 0) setActive(selected)
      else if (!highlighted) setActive(down ? 0 : last)
      else setActive((active + (down ? 1 : last)) % visible.length)
    } else if (e.key === 'Enter' || (!input && e.key === ' ')) {
      if (highlighted) choose(visible[active][0])
      else if (!input) setActive(Math.max(0, selected))
      else return
    } else if (!input && (e.key === 'Home' || e.key === 'End')) {
      setActive(e.key === 'Home' ? 0 : last)
    } else if (!input && e.key.length === 1 && !e.altKey) {
      const text =
        (e.timeStamp - prefix.current.time < 650 ? prefix.current.text : '') + e.key.toLowerCase()
      prefix.current = { text, time: e.timeStamp }
      const index = visible.findIndex(([, name]) => name.toLowerCase().startsWith(text))
      if (index >= 0) setActive(index)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const control = {
    role: 'combobox',
    'aria-label': label,
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    'aria-activedescendant': highlighted ? id + '-' + active : undefined,
    onKeyDown: keyDown,
    onBlur: close,
    value,
  }
  return (
    <span className="dropdown" ref={host}>
      {input ? (
        <>
          <input
            {...input}
            {...control}
            autoComplete="off"
            aria-autocomplete="list"
            onClick={() => {
              if (open && !filtering) return close()
              setFiltering(false)
              setActive(-1)
            }}
            onChange={(e) => {
              setFiltering(true)
              setActive(-1)
              change(e.target.value)
            }}
          />
          {!!items.length && <ChevronDown size={14} />}
        </>
      ) : (
        <button
          type="button"
          className="select"
          {...control}
          disabled={!items.length}
          onClick={(e) => {
            e.currentTarget.focus()
            if (open) close()
            else setActive(Math.max(selected, 0))
          }}
        >
          {children ?? <span>{items[selected]?.[1] ?? value}</span>}
          <ChevronDown size={14} />
        </button>
      )}
      {open && (
        <span
          className="dropdownList"
          popover="manual"
          id={id}
          role="listbox"
          aria-label={label + ' options'}
          ref={menu}
          onMouseDown={(e) => e.preventDefault()}
        >
          {visible.map(([key, name], index) => (
            <span
              key={key}
              id={id + '-' + index}
              role="option"
              aria-selected={key === value}
              data-active={active === index}
              onPointerMove={() => setActive(index)}
              onClick={(e) => {
                e.preventDefault()
                choose(key)
              }}
            >
              <span>{name}</span>
              {key === value && <Check size={15} />}
            </span>
          ))}
        </span>
      )}
    </span>
  )
}
