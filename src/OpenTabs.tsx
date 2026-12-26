import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties,
  type MouseEvent,
  type KeyboardEvent as ReactKeyEvent,
} from 'react'
import { ChevronRight, Pin, X } from 'lucide-react'
import type { Entry } from './model'
import {
  colors,
  filterTabs,
  groupDefaults,
  moveTab,
  replaceTab,
  visibleTabs,
  type TabState,
  type Slot,
  type TabGroup,
  type TabItem,
} from './tabGroups'
import { TabMenu, type TabPopup } from './TabMenu'
import type { TabBehavior } from './SidebarControls'
import { Method } from './Workspace'

import { groupDelay, scrollTabs, tabDrop, type Drop, type TabDrag } from './tabDrag'

type TabProps = {
  entries: Entry[]
  collections: Entry[]
  active: string
  drafts: Record<string, Entry>
  open: (id: string) => void
  close: (entry: Entry) => void
  state: TabState
  auto?: { toggle: (group: TabGroup) => void; restore: () => void }
  pin: (item: TabItem) => void
  setState: (state: TabState) => void
  tabBehavior: TabBehavior
  newTab: (groupId: string) => void
  closeTabs: (ids: string[]) => void
}

export function OpenTabs(props: TabProps) {
  return (
    <div className="tabRows">
      {props.state.pinned.length > 0 && <TabRow {...props} pinned />}
      <TabRow {...props} />
    </div>
  )
}

function TabRow({
  entries,
  collections,
  active,
  drafts,
  open,
  close,
  state,
  auto,
  pin,
  setState,
  tabBehavior,
  newTab,
  closeTabs,
  pinned = false,
}: TabProps & { pinned?: boolean }) {
  const items = pinned ? state.pinned : state.tabs
  function update(next: TabItem[]) {
    setState(pinned ? { ...state, pinned: next } : { ...state, tabs: next })
  }
  const [popup, setPopup] = useState<TabPopup>()
  const byId = new Map(entries.map((entry) => [entry.id, entry]))
  const slots = visibleTabs(items)
  const strip = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const drag = useRef<TabDrag | null>(null)
  const dragged = useRef(false)
  const [preview, setPreview] = useState<Drop>()
  const activeGroup = slots.find((slot) => slot.header && slot.group?.tabs.includes(active))?.group

  useEffect(() => {
    strip.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, activeGroup?.id, activeGroup?.collapsed, state.pinned])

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
        dragged.current = true
        cancel()
      } else if (event.key === 'Shift') {
        current.shift = pinned || event.shiftKey
        if (current.preview) schedule(current)
      }
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('keyup', keys)
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    return () => {
      window.removeEventListener('keydown', keys)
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

  function commit(drop: Drop, current: TabDrag) {
    const origin = slots[drop.from]
    const target = slots[drop.target]
    if (drop.mode === 'create') {
      const rest = filterTabs(items, (id) => id !== origin.id)
      const group: TabGroup = {
        ...groupDefaults(
          [...state.pinned, ...rest].filter((item): item is TabGroup => typeof item !== 'string'),
        ),
        id: crypto.randomUUID(),
        collapsed: false,
        tabs: [target.id, origin.id],
      }
      update(replaceTab(rest, target.id, group))
      setPopup({
        slot: { id: group.id, group, header: true },
        left: Math.max(8, Math.min(current.x, window.innerWidth - 264)),
        top: current.row.bottom + 4,
      })
    } else if (target !== origin) {
      update(moveTab(items, origin, target, drop.after, drop.mode !== 'move'))
    }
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

  const target = preview && slots[preview.target]
  const source = preview && slots[preview.from]
  const grouping = preview?.mode === 'create' || preview?.mode === 'join'
  function tabProps(slot: Slot, index: number) {
    const { group, header } = slot
    const moving = preview && index >= preview.from && index <= preview.last
    const selected = header ? group?.collapsed && group.tabs.includes(active) : slot.id === active
    function options(event: MouseEvent<HTMLElement> | ReactKeyEvent<HTMLElement>) {
      event.preventDefault()
      if (drag.current) {
        dragged.current = true
        cancel()
      }
      const rect = event.currentTarget.getBoundingClientRect()
      const x = 'clientX' in event && event.clientX ? event.clientX : rect.left
      setPopup({ slot, left: Math.max(8, Math.min(x, window.innerWidth - 264)), top: rect.bottom + 4 })
    }
    function select() {
      if (header && group) {
        if (auto) return auto.toggle(group)
        update(items.map((item) => (item === group ? { ...group, collapsed: !group.collapsed } : item)))
      } else open(slot.id)
    }
    return {
      className:
        (header ? 'tabGroup' : 'filetab') +
        (pinned ? ' pinned' : '') +
        (slot.id === state.previewId ? ' previewTab' : '') +
        (selected ? ' current' : '') +
        (preview?.target === index && grouping ? ' groupTarget' : '') +
        (preview?.target === index && preview.pending ? ' groupPending' : '') +
        (preview?.marker === index ? (preview.after ? ' insertAfter' : ' insertBefore') : '') +
        (group ? ' grouped' : '') +
        (moving ? ' moving' : ''),
      style: {
        '--group-color': group && colors[group.color],
        '--hold-time': groupDelay + 'ms',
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
        className={'openTabs' + (pinned ? ' pinnedTabs' : '') + (preview ? ' reordering' : '')}
        onWheel={(event) => {
          event.currentTarget.scrollLeft += event.deltaY
          if (drag.current && dragged.current) schedule(drag.current)
        }}
        onPointerMove={(event) => move(event)}
        onPointerUp={(event) => {
          if (drag.current?.pointer !== event.pointerId) return
          move(event, true)
          cancel()
        }}
        onPointerCancel={cancel}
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
                data-tip={
                  preview
                    ? undefined
                    : group.name + (pinned ? ' · Pinned group' : '') + ' · Right-click for group options'
                }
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
                  {pinned && <Pin size={12} aria-hidden="true" />}
                  <strong>{group.name}</strong>
                  <small>{group.tabs.length}</small>
                  {group.collapsed && group.tabs.some((tab) => drafts[tab]) && (
                    <i data-tip="Unsaved changes" />
                  )}
                </span>
              </button>
            )
          const entry = byId.get(id)!
          const temporary = id === state.previewId
          return (
            <div
              key={id}
              {...tabProps(slot, index)}
              role="button"
              tabIndex={0}
              data-tip={
                preview
                  ? undefined
                  : entry.name +
                    (temporary
                      ? ' · Preview · Double-click to keep open'
                      : pinned
                        ? ' · Pinned'
                        : ' · Right-click for tab options')
              }
              aria-description={temporary ? 'Preview tab. Double-click to keep open.' : undefined}
              onDoubleClick={temporary ? () => tabBehavior.keep(id) : undefined}
              onMouseDown={(event) => {
                if (event.button === 1 && !pinned) close(entry)
              }}
            >
              <Method
                entry={entry}
                collection={!!entry.item && collections.some((n) => n.id === entry.id)}
              />
              <span>{entry.name}</span>
              <button
                className={drafts[id] ? 'dirty' : ''}
                data-tip=""
                aria-label={(pinned ? 'Unpin ' : 'Close ') + entry.name}
                onClick={(event) => {
                  event.stopPropagation()
                  if (pinned) pin(id)
                  else close(entry)
                }}
              >
                {pinned ? <Pin size={13} /> : <X size={14} />}
              </button>
            </div>
          )
        })}
      </div>
      <div ref={ghost} className="tabDragPreview" aria-hidden="true">
        {preview && source && target && (
          <div className={grouping ? 'tabGroupHint ready' : preview.pending ? 'tabGroupHint' : ''}>
            <strong>{source.header ? source.group?.name : byId.get(source.id)?.name}</strong>
            {grouping || preview.pending ? (
              <small>
                <b>{grouping ? 'Drop to group' : 'Hold to group'}</b>
                {target.group && ' · ' + target.group.name}
              </small>
            ) : null}
          </div>
        )}
      </div>
      {popup && (
        <TabMenu
          key={popup.slot.id}
          popup={popup}
          restoreCustom={auto?.restore}
          togglePin={pin}
          state={state}
          tabBehavior={tabBehavior}
          pinned={pinned}
          setState={setState}
          dismiss={() => setPopup(undefined)}
          newTab={newTab}
          closeTabs={closeTabs}
          close={() => close(byId.get(popup.slot.id)!)}
          dirty={(id) => !!drafts[id]}
        />
      )}
    </>
  )
}
