import { useEffect, useRef, useState, type HTMLAttributes, type PointerEvent } from 'react'
import { scrollTabs, tabDrop, type Drop, type TabDrag } from './tabDrag'
import type { Slot, TabItem } from './tabGroups'

export function useTabDrag(
  items: TabItem[],
  slots: Slot[],
  pinned: boolean,
  auto: boolean,
  commit: (drop: Drop, drag: TabDrag) => void,
) {
  const strip = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const drag = useRef<TabDrag | null>(null)
  const dragged = useRef(false)
  const [preview, setPreview] = useState<Drop>()
  function cancel() {
    if (drag.current?.frame != null) cancelAnimationFrame(drag.current.frame)
    drag.current = null
    setPreview(undefined)
  }

  useEffect(() => {
    function keys(event: KeyboardEvent) {
      const current = drag.current
      if (!current) return
      if (event.key === 'Escape') {
        event.preventDefault()
        dragged.current = true
        cancel()
      } else if (event.key === 'Shift') {
        current.shift = pinned || event.shiftKey
        if (current.preview) schedule(current)
      }
    }
    window.addEventListener('keydown', keys, true)
    window.addEventListener('keyup', keys)
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    return () => {
      window.removeEventListener('keydown', keys, true)
      window.removeEventListener('keyup', keys)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
      if (drag.current) cancel()
    }
  }, [items])

  function start(event: PointerEvent<HTMLElement>, from: number) {
    if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('.filetab button'))
      return
    dragged.current = false
    const row = strip.current!
    if (auto || slots.length < 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const source = slots[from]
    drag.current = {
      pointer: event.pointerId,
      from,
      last: source.header ? slots.findLastIndex((slot) => slot.group === source.group) : from,
      startX: event.clientX,
      x: event.clientX,
      shift: pinned || event.shiftKey,
      row: row.getBoundingClientRect(),
      scroll: row.scrollLeft,
      rects: Array.from(row.children, (tab) => tab.getBoundingClientRect()),
    }
  }

  function schedule(current: TabDrag) {
    if (current.frame != null) return
    current.frame = requestAnimationFrame((now) => {
      current.frame = undefined
      if (drag.current !== current) return
      const row = strip.current!
      const scrolling = scrollTabs(row, current, now)
      const next = tabDrop(current, slots, row.scrollLeft, now, scrolling)
      // Follow the pointer without re-rendering every open tab on each frame.
      const left = Math.max(
        0,
        Math.min(current.x - current.row.left - 24, window.innerWidth - current.row.left - 238),
      )
      ghost.current!.style.transform = 'translate3d(' + (row.offsetLeft + left) + 'px,0,0)'
      const previous = current.preview
      if (
        !previous ||
        previous.target !== next.target ||
        previous.mode !== next.mode ||
        previous.after !== next.after ||
        previous.pending !== next.pending
      ) {
        current.preview = next
        setPreview(next)
      }
      if (scrolling || next.pending) schedule(current)
    })
  }

  function move(event: PointerEvent<HTMLDivElement>, drop = false) {
    const current = drag.current
    if (current?.pointer !== event.pointerId) return
    const { clientX: x, clientY: y } = event
    const { row } = current
    const outside = x < row.left - 24 || x > row.right + 24 || y < row.top - 14 || y > row.bottom + 14
    if (!dragged.current && !outside && Math.abs(x - current.startX) < 4) return
    dragged.current = true
    current.x = x
    current.shift = pinned || event.shiftKey
    if (outside) {
      if (current.frame != null) cancelAnimationFrame(current.frame)
      current.frame = undefined
      current.hover = undefined
      current.preview = undefined
      setPreview(undefined)
    } else if (drop) {
      // A release between frames can change the insertion point, but it
      // must never finish a hold before the grouping cue has appeared.
      if (preview?.mode !== 'create' && preview?.mode !== 'join') current.hover = undefined
      commit(tabDrop(current, slots, strip.current!.scrollLeft, performance.now(), false), current)
    } else schedule(current)
  }

  function cancelForMenu() {
    if (drag.current) {
      dragged.current = true
      cancel()
    }
  }
  const handlers: HTMLAttributes<HTMLDivElement> = {
    onWheel: (event) => {
      event.currentTarget.scrollLeft += event.deltaY
      if (drag.current && dragged.current) schedule(drag.current)
    },
    onPointerMove: (event) => move(event),
    onPointerUp: (event) => {
      if (drag.current?.pointer !== event.pointerId) return
      move(event, true)
      cancel()
    },
    onPointerCancel: cancel,
    onLostPointerCapture: (event) => {
      if (drag.current?.pointer === event.pointerId) cancel()
    },
  }
  return { strip, ghost, dragged, preview, start, cancelForMenu, handlers }
}
