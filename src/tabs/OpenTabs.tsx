import type { ToolTabs } from './toolTabs'
import { ChevronRight, FileCode2, ListChecks, Play, Pin, X } from 'lucide-react'
import {
  useEffect,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type KeyboardEvent as ReactKeyEvent,
} from 'react'
import type { Entry } from '../model'
import { Method } from '../ui/Method'
import type { TabBehavior } from '../workspace/SidebarControls'
import { groupDelay, type Drop, type TabDrag } from './tabDrag'
import {
  colors,
  filterTabs,
  groupDefaults,
  moveTab,
  replaceTab,
  visibleTabs,
  type Slot,
  type TabGroup,
  type TabItem,
  type TabState,
} from './tabGroups'
import { TabMenu, type TabPopup } from './TabMenu'
import { useTabDrag } from './useTabDrag'

type TabProps = {
  entries: Entry[]
  collections: Entry[]
  active: string
  dirty: (id: string) => boolean
  tools: ToolTabs
  locked: (id: string) => boolean
  runningId?: string
  open: (id: string) => void
  close: (entry: Entry) => void
  state: TabState
  auto?: { toggle: (group: TabGroup) => void; restore: () => void }
  pin: (item: TabItem) => void
  setState: (state: TabState) => void
  tabBehavior: TabBehavior
  newTab?: (groupId: string) => void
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
  dirty,
  tools,
  locked,
  runningId,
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
  const { strip, ghost, dragged, preview, start, cancelForMenu, handlers } = useTabDrag(
    items,
    slots,
    pinned,
    !!auto,
    commit,
  )
  const activeGroup = slots.find((slot) => slot.header && slot.group?.tabs.includes(active))?.group

  useEffect(() => {
    strip.current?.querySelector('.current')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active, activeGroup?.id, activeGroup?.collapsed, state.pinned])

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
        left: current.x,
        top: current.row.bottom + 4,
      })
    } else if (target !== origin) {
      update(moveTab(items, origin, target, drop.after, drop.mode !== 'move'))
    }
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
      cancelForMenu()
      const rect = event.currentTarget.getBoundingClientRect()
      const x = 'clientX' in event && event.clientX ? event.clientX : rect.left
      setPopup({ slot, left: x, top: rect.bottom + 4 })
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
        (state.previewIds?.includes(slot.id) ? ' previewTab' : '') +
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
        {...handlers}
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
                  {group.collapsed && group.tabs.some(dirty) && <i data-tip="Unsaved changes" />}
                </span>
              </button>
            )
          const entry = byId.get(id)!
          const temporary = state.previewIds?.includes(id)
          const tool = tools[id]
          const running = id === runningId
          const label = entry.name + (running ? ' · Running' : '')
          return (
            <div
              key={id}
              {...tabProps(slot, index)}
              role="button"
              data-tool={tool?.kind}
              aria-current={id === active || undefined}
              aria-label={tool && label + ' · ' + tool.kind + ' tab'}
              tabIndex={0}
              data-tip={
                preview
                  ? undefined
                  : label +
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
              {tool?.kind === 'Specs' ? (
                <FileCode2 size={15} />
              ) : tool?.kind === 'Runner' ? (
                running ? (
                  <Play size={15} className="GET" />
                ) : (
                  <ListChecks size={15} />
                )
              ) : (
                <Method
                  entry={entry}
                  collection={!!entry.item && collections.some((n) => n.id === entry.id)}
                />
              )}
              <span>{label}</span>
              <button
                className={dirty(id) ? 'dirty' : ''}
                disabled={!pinned && locked(id)}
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
          dirty={dirty}
        />
      )}
    </>
  )
}
