import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties,
  type MouseEvent,
  type KeyboardEvent as ReactKeyEvent,
} from 'react'
import { ChevronRight, X } from 'lucide-react'
import type { Entry } from './model'
import { colors, moveTab, visibleTabs, type Slot, type TabGroup, type TabItem } from './tabGroups'
import { TabMenu, type TabPopup } from './TabMenu'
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

type Preview = {
  from: number
  last: number
  to: number
  offset: number
  width: number
  destination?: TabGroup
}

function tabOffset(index: number, { from, last, to, offset, width }: Preview) {
  if (index >= from && index <= last) return offset
  if (index > last && index <= to) return -width
  if (index < from && index >= to) return width
  return 0
}

export function OpenTabs({
  entries,
  active,
  drafts,
  open,
  close,
  tabs: items,
  update,
  newTab,
  closeGroup,
}: {
  entries: Entry[]
  active: string
  drafts: Record<string, Entry>
  open: (id: string) => void
  close: (entry: Entry) => void
  tabs: TabItem[]
  update: (items: TabItem[]) => void
  newTab: (groupId: string) => void
  closeGroup: (ids: string[]) => void
}) {
  const [popup, setPopup] = useState<TabPopup>()
  const byId = new Map(entries.map((entry) => [entry.id, entry]))
  const slots = visibleTabs(items)
  const strip = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const [preview, setPreview] = useState<Preview>()
  const activeGroup = slots.find((slot) => slot.header && slot.group?.tabs.includes(active))?.group

  useEffect(() => {
    strip.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, activeGroup?.id, activeGroup?.collapsed])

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

  function start(event: PointerEvent<HTMLElement>, source: number) {
    if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('.filetab button'))
      return
    dragged.current = false
    const row = strip.current!
    if (slots.length < 2) return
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
    const origin = slots[source]
    const last = origin.header ? slots.findLastIndex((item) => item.group === origin.group) : source
    const width = tabs[last].right - tab.left
    const updatePosition = () => {
      const shift = row.scrollLeft - scroll
      const offset = Math.max(
        tabs[0].left - tab.left,
        Math.min(tabs[tabs.length - 1].right - tabs[last].right, x - startX + shift),
      )
      let to = tabs.findIndex((rect) => x + shift < rect.right)
      if (to === -1) to = tabs.length - 1
      const target = slots[to]
      const after = source < to
      // Group labels move the whole block. Individual tabs can join the target group.
      if (origin.header && target.group) {
        to = after
          ? slots.findLastIndex((item) => item.group === target.group)
          : slots.findIndex((item) => item.group === target.group)
      } else if (!origin.header && target.header && !after) {
        to++
      }
      if (drop) {
        if (target !== origin) update(moveTab(items, origin, target, after))
        return
      }
      setPreview({ from: source, last, to, offset, width, destination: target.group })
      const edge = 32
      const speed = Math.min(0, x - bounds.left - edge) + Math.max(0, x - bounds.right + edge)
      if (speed) {
        const previous = row.scrollLeft
        row.scrollLeft += speed / 3
        if (row.scrollLeft !== previous) current.frame = requestAnimationFrame(updatePosition)
      }
    }
    updatePosition()
  }

  function tabProps(slot: Slot, index: number) {
    const { group, header } = slot
    const moving = preview && index >= preview.from && index <= preview.last
    const previewGroup = moving && !slots[preview.from].header ? preview.destination : group
    const selected = header ? group?.collapsed && group.tabs.includes(active) : slot.id === active
    function options(event: MouseEvent<HTMLElement> | ReactKeyEvent<HTMLElement>) {
      event.preventDefault()
      const rect = event.currentTarget.getBoundingClientRect()
      const x = 'clientX' in event && event.clientX ? event.clientX : rect.left
      setPopup({ slot, left: Math.max(8, Math.min(x, window.innerWidth - 264)), top: rect.bottom + 4 })
    }
    function select() {
      if (header && group) {
        update(items.map((item) => (item === group ? { ...group, collapsed: !group.collapsed } : item)))
      } else open(slot.id)
    }
    return {
      className:
        (header ? 'tabGroup' : 'filetab') +
        (selected ? ' current' : '') +
        (previewGroup ? ' grouped' : '') +
        (moving ? ' moving' : ''),
      style: {
        '--group-color': previewGroup && colors[previewGroup.color],
        transform: preview ? 'translateX(' + tabOffset(index, preview) + 'px)' : undefined,
      } as CSSProperties,
      onPointerDown: (event: PointerEvent<HTMLElement>) => start(event, index),
      onClick(event: MouseEvent<HTMLElement>) {
        if (!dragged.current || !event.detail) select()
      },
      onContextMenu: options,
      onKeyDown(event: ReactKeyEvent<HTMLElement>) {
        if (event.target !== event.currentTarget) return
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) options(event)
        else if (!header && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          select()
        }
      },
    }
  }

  return (
    <>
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
        {slots.map((slot, index) => {
          const { id, group, header } = slot
          if (header && group)
            return (
              <button
                key={'group-' + id}
                {...tabProps(slot, index)}
                title={group.name + ' · Right-click to edit group'}
                aria-expanded={!group.collapsed}
                aria-label={
                  group.name +
                  ' tab group, ' +
                  group.tabs.length +
                  (group.tabs.length === 1 ? ' tab' : ' tabs')
                }
              >
                <span>
                  <ChevronRight size={12} className={group.collapsed ? '' : 'rotated'} />
                  <strong>{group.name}</strong>
                  <small>{group.tabs.length}</small>
                  {group.collapsed && group.tabs.some((tab) => drafts[tab]) && (
                    <i title="Unsaved changes" />
                  )}
                </span>
              </button>
            )
          const entry = byId.get(id)!
          return (
            <div
              key={id}
              {...tabProps(slot, index)}
              role="button"
              tabIndex={0}
              title={entry.name + ' · Right-click for tab groups'}
              onMouseDown={(event) => {
                if (event.button === 1) close(entry)
              }}
            >
              <Method entry={entry} />
              <span>{entry.name}</span>
              <button
                className={drafts[id] ? 'dirty' : ''}
                title={'Close ' + entry.name}
                onClick={(event) => {
                  event.stopPropagation()
                  close(entry)
                }}
              >
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
      {popup && (
        <TabMenu
          key={popup.slot.id}
          popup={popup}
          tabs={items}
          update={update}
          dismiss={() => setPopup(undefined)}
          newTab={newTab}
          closeGroup={closeGroup}
          close={() => close(byId.get(popup.slot.id)!)}
          dirty={(id) => !!drafts[id]}
        />
      )}
    </>
  )
}
