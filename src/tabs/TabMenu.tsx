import {
  BookmarkCheck,
  Check,
  CopyX,
  FolderPlus,
  Group,
  Minus,
  Pin,
  PinOff,
  Plus,
  Ungroup,
  X,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { KeepTabsOption, type TabBehavior } from '../workspace/SidebarControls'
import {
  addToGroup,
  colors,
  groupDefaults,
  palette,
  replaceTab,
  tabIds,
  type Slot,
  type TabGroup,
  type TabItem,
  type TabState,
} from './tabGroups'

export type TabPopup = { slot: Slot; left: number; top: number }
type MenuMode = 'tab' | 'edit' | { title: string; ids: string[]; unsaved: number; action: string }

export function TabMenu({
  popup,
  restoreCustom,
  togglePin,
  state,
  tabBehavior,
  pinned,
  setState,
  dismiss,
  close,
  newTab,
  closeTabs,
  dirty,
}: {
  popup: TabPopup
  restoreCustom?: () => void
  togglePin: (item: TabItem) => void
  state: TabState
  tabBehavior?: TabBehavior
  pinned: boolean
  setState: (state: TabState) => void
  dismiss: () => void
  close: () => void
  newTab: (groupId: string) => void
  closeTabs: (ids: string[]) => void
  dirty: (id: string) => boolean
}) {
  const tabs = pinned ? state.pinned : state.tabs
  const regularIds = tabIds(state.tabs)
  const pinnedIds = tabIds(state.pinned)
  const { slot, left, top } = popup
  const groups = [...state.pinned, ...state.tabs].filter(
    (item): item is TabGroup => typeof item !== 'string',
  )
  // The rail can rebuild a group's member list after a drop.
  const group = slot.header ? groups.find((item) => item.id === slot.id) : undefined
  const [mode, setMode] = useState<MenuMode>(group ? 'edit' : 'tab')
  const defaults = group ?? groupDefaults(groups)
  const [name, setName] = useState(defaults.name)
  const [color, setColor] = useState(defaults.color)
  const menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // Some browsers dispatch contextmenu before pointerup. Only a new
    // outside press should dismiss the menu, never the opening release.
    function outside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) dismiss()
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        dismiss()
      }
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape, true)
    }
  }, [dismiss])
  useLayoutEffect(() => {
    const node = menu.current!
    node.showPopover()
    const input = node.querySelector('input')
    if (input) {
      input.focus()
      input.select()
    } else node.querySelector('button')?.focus()
  }, [mode])

  function commit(next: TabItem[]) {
    setState(pinned ? { ...state, pinned: next } : { ...state, tabs: next })
    dismiss()
  }
  function pin() {
    togglePin(group ?? slot.id)
    dismiss()
  }
  function finishClose(ids: string[]) {
    dismiss()
    closeTabs(ids)
  }
  function requestClose(ids: string[], title: string, action = 'Close all tabs') {
    const unsaved = ids.filter(dirty).length
    if (unsaved || ids.some((id) => pinnedIds.includes(id))) setMode({ ids, title, unsaved, action })
    else finishClose(ids)
  }
  function save() {
    if (!name.trim()) return
    const fields = { name: name.trim(), color }
    if (group) commit(tabs.map((item) => (item === group ? { ...group, ...fields } : item)))
    else
      commit(
        replaceTab(tabs, slot.id, {
          ...fields,
          id: crypto.randomUUID(),
          collapsed: false,
          tabs: [slot.id],
        }),
      )
  }

  return (
    <div
      ref={menu}
      popover="manual"
      role="dialog"
      aria-label={
        typeof mode === 'object'
          ? mode.title
          : group
            ? restoreCustom
              ? 'Group options'
              : 'Edit tab group'
            : 'Tab options'
      }
      className="menu fixed tabMenu"
      style={{ '--tab-x': left + 'px', top } as React.CSSProperties}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {mode === 'tab' ? (
        <>
          {state.previewId === slot.id && (
            <button
              onClick={() => {
                tabBehavior?.keep(slot.id)
                dismiss()
              }}
            >
              <BookmarkCheck />
              Keep this tab open
            </button>
          )}
          <button onClick={pin}>
            {pinned ? <PinOff /> : <Pin />}
            {pinned ? 'Unpin tab' : 'Pin tab'}
          </button>
          {!restoreCustom && !pinned && (
            <button onClick={() => setMode('edit')}>
              <FolderPlus />
              Add tab to new group
            </button>
          )}
          {!restoreCustom &&
            groups
              .filter((item) => item.id !== slot.group?.id && (!pinned || state.pinned.includes(item)))
              .map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    setState(addToGroup(state, slot.id, item))
                    dismiss()
                  }}
                >
                  <span className="groupDot" style={{ background: colors[item.color] }} />
                  <span>Add to {item.name}</span>
                  {state.pinned.includes(item) && <Pin size={13} aria-label="Pinned group" />}
                </button>
              ))}
          {!restoreCustom && slot.group && (
            <button onClick={() => commit(replaceTab(tabs, slot.id, slot.id))}>
              <Minus />
              Remove from group
            </button>
          )}
          <hr />
          <button
            onClick={() => {
              dismiss()
              close()
            }}
          >
            <X />
            Close tab
          </button>
        </>
      ) : typeof mode === 'object' ? (
        <div className="groupEditor">
          <strong>{mode.title}</strong>
          {mode.ids.some((id) => pinnedIds.includes(id)) && <p>This includes your pinned tabs.</p>}
          {mode.unsaved > 0 && (
            <p>
              This will discard unsaved changes in {mode.unsaved} {mode.unsaved === 1 ? 'tab' : 'tabs'}.
            </p>
          )}
          <div className="buttons">
            <button onClick={dismiss}>Cancel</button>
            <button className="DELETE" onClick={() => finishClose(mode.ids)}>
              {mode.unsaved ? 'Discard and close' : mode.action}
            </button>
          </div>
        </div>
      ) : (
        <>
          {!restoreCustom && (
            <form
              className="groupEditor"
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
            >
              <strong>{group ? 'Edit tab group' : 'New tab group'}</strong>
              <input
                aria-label="Group name"
                placeholder="Group name"
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <div className="groupColors" role="group" aria-label="Group color">
                {palette.map((c) => (
                  <button
                    key={c}
                    type="button"
                    data-tip=""
                    aria-label={c}
                    aria-pressed={color === c}
                    style={{ background: colors[c] }}
                    onClick={() => setColor(c)}
                  >
                    {color === c && <Check size={13} />}
                  </button>
                ))}
              </div>
              <div className="buttons">
                <button type="button" onClick={dismiss}>
                  Cancel
                </button>
                <button className="solid" disabled={!name.trim()}>
                  {group ? 'Save' : 'Create group'}
                </button>
              </div>
            </form>
          )}
          {group && (
            <>
              {!restoreCustom && <hr />}
              <button onClick={pin}>
                {pinned ? <PinOff /> : <Pin />}
                {pinned ? 'Unpin group' : 'Pin group'}
              </button>
              {!restoreCustom && (
                <>
                  {tabBehavior && (
                    <button
                      onClick={() => {
                        dismiss()
                        newTab(group.id)
                      }}
                    >
                      <Plus />
                      New tab in group
                    </button>
                  )}
                  <button
                    onClick={() =>
                      commit(tabs.flatMap<TabItem>((item) => (item === group ? group.tabs : [item])))
                    }
                  >
                    <Ungroup />
                    Ungroup
                  </button>
                </>
              )}
              <button
                onClick={() => requestClose(group.tabs, 'Close ' + group.name + '?', 'Close group')}
              >
                <X />
                Close group
              </button>
            </>
          )}
        </>
      )}
      {(mode === 'tab' || (mode === 'edit' && group)) && (
        <>
          {state.pinned.length > 0 && regularIds.length > 0 && (
            <button onClick={() => requestClose(regularIds, 'Close unpinned tabs?')}>
              <Pin />
              Close unpinned tabs
            </button>
          )}
          <button onClick={() => requestClose([...pinnedIds, ...regularIds], 'Close all tabs?')}>
            <CopyX />
            Close all tabs
          </button>
          {tabBehavior && <hr />}
          {restoreCustom && (
            <button
              onClick={() => {
                dismiss()
                restoreCustom()
              }}
            >
              <Group />
              Restore custom tab groups
            </button>
          )}
          {tabBehavior && <KeepTabsOption mode={tabBehavior} dismiss={dismiss} />}
        </>
      )}
    </div>
  )
}
