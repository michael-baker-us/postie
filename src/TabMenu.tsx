import { useLayoutEffect, useRef, useState } from 'react'
import { Check, FolderPlus, Minus, Plus, Ungroup, X } from 'lucide-react'
import {
  colors,
  openTab,
  filterTabs,
  replaceTab,
  type Slot,
  type TabGroup,
  type TabItem,
} from './tabGroups'

export type TabPopup = { slot: Slot; left: number; top: number }
const palette = Object.keys(colors) as Array<keyof typeof colors>

export function TabMenu({
  popup,
  tabs,
  update,
  dismiss,
  close,
  newTab,
  closeGroup,
  dirty,
}: {
  popup: TabPopup
  tabs: TabItem[]
  update: (items: TabItem[]) => void
  dismiss: () => void
  close: () => void
  newTab: (groupId: string) => void
  closeGroup: (ids: string[]) => void
  dirty: (id: string) => boolean
}) {
  const { slot, left, top } = popup
  const group = slot.header ? slot.group : undefined
  const groups = tabs.filter((item): item is TabGroup => typeof item !== 'string')
  const [mode, setMode] = useState<'tab' | 'edit' | 'confirm'>(group ? 'edit' : 'tab')
  const [name, setName] = useState(group?.name ?? 'Group ' + (groups.length + 1))
  const [color, setColor] = useState(
    group?.color ?? palette.find((c) => !groups.some((g) => g.color === c)) ?? palette[0],
  )
  const menu = useRef<HTMLDivElement>(null)
  const unsaved = group?.tabs.filter(dirty).length ?? 0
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
    update(next)
    dismiss()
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
      popover="auto"
      role="dialog"
      aria-label={group ? 'Edit tab group' : 'Tab options'}
      className="menu fixed tabMenu"
      style={{ left, top }}
      onToggle={(e) => {
        if (e.newState === 'closed') dismiss()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') dismiss()
      }}
    >
      {mode === 'tab' ? (
        <>
          <button onClick={() => setMode('edit')}>
            <FolderPlus />
            Add tab to new group
          </button>
          {groups
            .filter((item) => item !== slot.group)
            .map((item) => (
              <button
                key={item.id}
                onClick={() =>
                  commit(
                    openTab(
                      filterTabs(tabs, (id) => id !== slot.id),
                      slot.id,
                      item.id,
                    ),
                  )
                }
              >
                <span className="groupDot" style={{ background: colors[item.color] }} />
                <span>Add to {item.name}</span>
              </button>
            ))}
          {slot.group && (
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
      ) : mode === 'confirm' && group ? (
        <div className="groupEditor">
          <strong>Close {group.name}?</strong>
          <p>
            Closing this group will discard unsaved changes in {unsaved} {unsaved === 1 ? 'tab' : 'tabs'}
            .
          </p>
          <div className="buttons">
            <button onClick={dismiss}>Cancel</button>
            <button
              className="DELETE"
              onClick={() => {
                dismiss()
                closeGroup(group.tabs)
              }}
            >
              Discard and close
            </button>
          </div>
        </div>
      ) : (
        <>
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
                  title={c}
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
          {group && (
            <>
              <hr />
              <button
                onClick={() => {
                  dismiss()
                  newTab(group.id)
                }}
              >
                <Plus />
                New tab in group
              </button>
              <button
                onClick={() =>
                  commit(tabs.flatMap<TabItem>((item) => (item === group ? group.tabs : [item])))
                }
              >
                <Ungroup />
                Ungroup
              </button>
              <button
                onClick={() => {
                  if (unsaved) return setMode('confirm')
                  dismiss()
                  closeGroup(group.tabs)
                }}
              >
                <X />
                Close group
              </button>
            </>
          )}
        </>
      )}
    </div>
  )
}
