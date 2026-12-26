import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { X } from 'lucide-react'
import type { Entry } from './model'
import { Method } from './Workspace'

type Drag = {
  pointer: number
  source: number
  startX: number
  scroll: number
  bounds: DOMRect
  tabs: DOMRect[]
  frame?: number
}

type Preview = { from: number; to: number; offset: number; width: number }

function tabOffset(index: number, { from, to, offset, width }: Preview) {
  if (index === from) return offset
  if (index > from && index <= to) return -width
  if (index < from && index >= to) return width
  return 0
}

export function OpenTabs({
  entries,
  active,
  drafts,
  open,
  close,
  reorder,
}: {
  entries: Entry[]
  active: string
  drafts: Record<string, Entry>
  open: (id: string) => void
  close: (entry: Entry) => void
  reorder: (ids: string[]) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const [preview, setPreview] = useState<Preview>()

  useEffect(() => {
    strip.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  function cancel() {
    if (drag.current?.frame != null) cancelAnimationFrame(drag.current.frame)
    drag.current = null
    setPreview(undefined)
  }

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && drag.current) {
        dragged.current = true
        cancel()
      }
    }
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
      if (drag.current?.frame != null) cancelAnimationFrame(drag.current.frame)
    }
  }, [])

  function start(event: PointerEvent<HTMLDivElement>, source: number) {
    if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('button')) return
    dragged.current = false
    const row = strip.current!
    if (entries.length < 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    // Measure once, before the preview starts moving tabs underneath the pointer.
    drag.current = {
      pointer: event.pointerId,
      source,
      startX: event.clientX,
      scroll: row.scrollLeft,
      bounds: row.getBoundingClientRect(),
      tabs: Array.from(row.children, (tab) => tab.getBoundingClientRect()),
    }
  }

  function move(event: PointerEvent<HTMLDivElement>, drop = false) {
    const current = drag.current
    if (current?.pointer !== event.pointerId) return
    const { source, startX, scroll, bounds, tabs } = current
    const { clientX: x, clientY: y } = event
    const outside = x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom
    if (!dragged.current && !outside && Math.abs(x - startX) < 5) return
    dragged.current = true
    if (current.frame != null) cancelAnimationFrame(current.frame)
    if (outside) {
      setPreview(undefined)
      return
    }
    const row = strip.current!
    const tab = tabs[source]
    const update = () => {
      const offset = Math.max(
        tabs[0].left - tab.left,
        Math.min(tabs[tabs.length - 1].right - tab.right, x - startX + row.scrollLeft - scroll),
      )
      const center = tab.left + tab.width / 2 + offset
      const to = tabs.findIndex((other) => center < other.right)
      if (drop) {
        if (source !== to) {
          const ids = entries.map((entry) => entry.id)
          const [moved] = ids.splice(source, 1)
          ids.splice(to, 0, moved)
          reorder(ids)
        }
        return
      }
      setPreview({ from: source, to, offset, width: tab.width })
      const edge = 32
      const speed = Math.min(0, x - bounds.left - edge) + Math.max(0, x - bounds.right + edge)
      if (speed) {
        const previous = row.scrollLeft
        row.scrollLeft += speed / 3
        if (row.scrollLeft !== previous) current.frame = requestAnimationFrame(update)
      }
    }
    update()
  }

  return (
    <div
      ref={strip}
      className={'openTabs' + (preview ? ' reordering' : '')}
      onWheel={(event) => {
        event.currentTarget.scrollLeft += event.deltaY
      }}
      onPointerMove={(event) => move(event)}
      onPointerUp={(event) => {
        if (drag.current?.pointer !== event.pointerId) return
        move(event, true)
        cancel()
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointer === event.pointerId) cancel()
      }}
    >
      {entries.map((entry, index) => (
        <div
          key={entry.id}
          className={
            'filetab' +
            (active === entry.id ? ' current' : '') +
            (preview?.from === index ? ' moving' : '')
          }
          style={preview ? { transform: 'translateX(' + tabOffset(index, preview) + 'px)' } : undefined}
          onPointerDown={(event) => start(event, index)}
          onClick={(event) => {
            if (!dragged.current || !event.detail) open(entry.id)
          }}
          onMouseDown={(event) => {
            if (event.button === 1) close(entry)
          }}
        >
          <Method entry={entry} />
          <span>{entry.name}</span>
          <button
            className={drafts[entry.id] ? 'dirty' : ''}
            title={'Close ' + entry.name}
            onClick={(event) => {
              event.stopPropagation()
              close(entry)
            }}
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
