import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderInput,
  FolderPlus,
  Pencil,
  Play,
  Trash2,
} from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { Action, Entry } from '../model'

export type TreeMenuTarget = {
  node: Entry
  trigger: HTMLElement
  point?: { x: number; y: number }
}
export function TreeMenu({
  menu,
  close,
  open,
  action,
  collections,
  roots,
}: {
  menu: TreeMenuTarget
  close: () => void
  open: (id: string) => void
  action: Action
  collections: boolean
  roots: Entry[]
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = menuRef.current!
    const { trigger, point } = menu
    function place() {
      const anchor = trigger.getBoundingClientRect()
      const { width, height } = panel.getBoundingClientRect()
      const left = point?.x ?? anchor.right - width
      const below = point?.y ?? anchor.bottom + 3
      const above = (point?.y ?? anchor.top - 3) - height
      const bottom = window.innerHeight - height - 8
      const top = below > bottom && above >= 8 ? above : below
      panel.style.left = Math.max(8, Math.min(left, window.innerWidth - width - 8)) + 'px'
      panel.style.top = Math.max(8, Math.min(top, bottom)) + 'px'
    }
    place()
    panel.querySelector('button')?.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [menu])
  return (
    <>
      <div className="dismiss" onClick={close} />
      <div
        ref={menuRef}
        className={
          'menu fixed treeMenu' + (collections && roots.includes(menu.node) ? ' collectionMenu' : '')
        }
        role="group"
        aria-label={'Actions for ' + menu.node.name}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            close()
            menu.trigger.focus({ preventScroll: true })
          }
        }}
        onClick={close}
      >
        <button onClick={() => open(menu.node.id)}>
          <ArrowRight />
          Open
        </button>
        {menu.node.item && (
          <>
            <button onClick={() => action('request', menu.node)}>
              <FilePlus2 />
              Add request
            </button>
            <button onClick={() => action('folder', menu.node)}>
              <FolderPlus />
              Add folder
            </button>
            <button onClick={() => action('run', menu.node)}>
              <Play />
              Run
            </button>
          </>
        )}
        {menu.node.values && (
          <button onClick={() => action('activate', menu.node)}>
            <Check />
            Set active
          </button>
        )}
        {roots.some((r) => r.id === menu.node.id) && (
          <button onClick={() => action('export', menu.node)}>
            <Download />
            Export for Newman
          </button>
        )}
        <hr />
        <button onClick={() => action('rename', menu.node)}>
          <Pencil />
          Rename
        </button>
        <button onClick={() => action('duplicate', menu.node)}>
          <Copy />
          Duplicate
        </button>
        {collections && (
          <>
            <button onClick={() => action('move', menu.node)}>
              <FolderInput />
              Move to…
            </button>
            <button onClick={() => action('up', menu.node)}>
              <ArrowUp />
              Move up
            </button>
            <button onClick={() => action('down', menu.node)}>
              <ArrowDown />
              Move down
            </button>
          </>
        )}
        <hr />
        <button className="DELETE" onClick={() => action('delete', menu.node)}>
          <Trash2 />
          Delete
        </button>
      </div>
    </>
  )
}
