import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { flatten, type Entry, type Info } from '../model'
import { useTreeRows } from '../ui/useTreeRows'

type Position = 'before' | 'after' | 'inside'
type Destination<T> = { position: 'root'; target?: never } | { position: Position; target: T }
export type TreeDrop = { source: string } & Destination<string>

function valid(source: Info, target: Info, position: Position) {
  if (source.node === target.node || target.parents.includes(source.node)) return false
  if (position === 'inside') return !!target.node.item
  // Only folders and collections can sit next to top-level collections.
  return !!target.parents.length || !!source.node.item
}

// The file format, runner and sidebar all use depth to distinguish a folder
// from a collection. Move the original subtree so tabs and drafts keep their IDs.
export function moveTreeItem(roots: Entry[], drop: TreeDrop): Entry[] | undefined {
  const nodes = flatten(roots)
  const source = nodes.find(({ node }) => node.id === drop.source)
  if (!source) return
  const from = source.parents.at(-1)?.item ?? roots
  let path: Entry[] = []
  let to = roots
  let index = roots.length
  if (drop.position === 'root') {
    if (!source.node.item || !source.parents.length) return
  } else {
    const target = nodes.find(({ node }) => node.id === drop.target)
    if (!target || !valid(source, target, drop.position)) return
    const inside = drop.position === 'inside'
    path = inside ? [...target.parents, target.node] : target.parents
    to = path.at(-1)?.item ?? roots
    index = inside ? to.length : to.indexOf(target.node) + Number(drop.position === 'after')
  }
  const previous = from.indexOf(source.node)
  if (from === to && previous < index) index--
  if (from === to && previous === index) return
  from.splice(previous, 1)
  to.splice(index, 0, source.node)
  return path
}

type DragMode = 'sidebar' | 'runner'
type Drag = {
  mode: DragMode
  pointer: number
  x: number
  y: number
  source: Info
  entries: Map<string, Info>
  tree: HTMLElement
  frame?: number
  timer?: number
  drop?: TreeDrop
}
type Preview = {
  source: Entry
  folder: boolean
  label: string
  target?: Entry
  position?: Position | 'root'
}
type Hit = Destination<Entry> & { collapsed?: boolean; label: string }

function dropAt(drag: Drag, x: number, y: number): Hit | undefined {
  const element = document.elementFromPoint(x, y)
  const { source, entries, tree, mode } = drag
  const below =
    element === tree && tree.lastElementChild && y > tree.lastElementChild.getBoundingClientRect().bottom
  if (mode === 'runner' && below) {
    const last = source.parents[0].item!.at(-1)!
    if (last !== source.node) return { position: 'after', target: last, label: 'After ' + last.name }
    return
  }
  if (
    mode === 'sidebar' &&
    source.node.item &&
    source.parents.length &&
    (element?.closest('.rootDrop') || below)
  )
    return { position: 'root', label: 'Make top-level collection' }
  const row = element?.closest<HTMLElement>('[data-tree-id]')
  if (!row || !tree.contains(row)) return
  const target = entries.get(row.dataset.treeId!)
  if (!target) return
  const rect = row.getBoundingClientRect()
  const offset = y - rect.top
  let position: Position = offset < rect.height / 2 ? 'before' : 'after'
  // Dragging one run folder over another reorders the entire block.
  if (target.node.item && (mode === 'sidebar' || !source.node.item)) {
    // Reserve just the outer few pixels for ordering. A drop on the name
    // or icon should nest even when the pointer isn't exactly centered.
    if (
      (!source.node.item && !target.parents.length) ||
      row.classList.contains('add-empty') ||
      (offset >= 5 && offset < rect.height - 5)
    )
      position = 'inside'
  } else if (
    Math.abs(offset - rect.height / 2) < 4 &&
    source.parents.length &&
    source.parents.at(-1) === target.parents.at(-1)
  ) {
    const siblings = source.parents.at(-1)!.item!
    position = siblings.indexOf(source.node) < siblings.indexOf(target.node) ? 'after' : 'before'
  }
  if (!valid(source, target, position)) return
  const into = position === 'inside'
  const root = !into && !target.parents.length
  const conversion =
    root && source.parents.length
      ? 'Make collection'
      : !root && !source.parents.length
        ? 'Convert to folder'
        : ''
  const placement = into ? 'into ' : position === 'before' ? 'before ' : 'after '
  const label = conversion
    ? conversion + ' · ' + placement + target.node.name
    : (into ? 'Move into ' : position === 'before' ? 'Before ' : 'After ') + target.node.name
  return {
    target: target.node,
    position,
    collapsed:
      (row.getAttribute('aria-expanded') ??
        row.querySelector('[aria-expanded]')?.getAttribute('aria-expanded')) === 'false',
    label,
  }
}

export function useTreeDrag(roots: Entry[], move: (drop: TreeDrop) => void, mode: DragMode = 'sidebar') {
  const entries = useMemo(() => new Map(flatten(roots).map((info) => [info.node.id, info])), [roots])
  const tree = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false)
  const [preview, setPreview] = useState<Preview>()
  const [opened, setOpened] = useState<Set<string>>(new Set())

  function cancel() {
    const current = drag.current
    if (!current) return
    if (current.frame != null) cancelAnimationFrame(current.frame)
    clearTimeout(current.timer)
    drag.current = null
    if (dragged.current) {
      setPreview(undefined)
      setOpened(new Set())
    }
  }

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && drag.current) {
        event.preventDefault()
        cancel()
      }
    }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [roots])

  function start(event: PointerEvent<HTMLElement>, node: Entry) {
    if (event.button !== 0 || !event.isPrimary) return
    dragged.current = false
    const target = event.target as Element
    if (target.closest('input') || (mode === 'sidebar' && target.closest('button'))) return
    drag.current = {
      mode,
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      source: entries.get(node.id)!,
      entries,
      tree: tree.current!,
    }
    // Keep ordinary clicks on the runner's disclosure buttons and checkbox labels.
    const handle = target.closest('button,label') ?? event.currentTarget
    handle.setPointerCapture(event.pointerId)
  }

  function update(current: Drag, x: number, y: number) {
    const hit = dropAt(current, x, y)
    const { source, drop } = current
    const bounds = current.tree.getBoundingClientRect()
    if (ghost.current) {
      const left =
        mode === 'runner'
          ? Math.max(6, bounds.left - 244)
          : Math.max(6, Math.min(Math.max(bounds.right + 8, x + 14), window.innerWidth - 242))
      const top = Math.max(6, Math.min(y - 24, window.innerHeight - 62))
      ghost.current.style.transform = `translate3d(${left}px,${top}px,0)`
    }
    if (!dragged.current || drop?.target !== hit?.target?.id || drop?.position !== hit?.position) {
      dragged.current = true
      clearTimeout(current.timer)
      current.drop =
        hit &&
        (hit.position === 'root'
          ? { source: source.node.id, position: 'root' }
          : { source: source.node.id, target: hit.target.id, position: hit.position })
      setPreview({
        source: source.node,
        folder: !!source.node.item && !!source.parents.length,
        target: hit?.target,
        position: hit?.position,
        label: hit?.label ?? 'Can’t drop here',
      })
      if (hit?.position === 'inside' && hit.collapsed && hit.target.item?.length) {
        current.timer = window.setTimeout(() => setOpened((old) => new Set(old).add(hit.target.id)), 480)
      }
    }
    if (current.frame != null) cancelAnimationFrame(current.frame)
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return
    const distance = Math.min(0, y - bounds.top - 28) + Math.max(0, y - bounds.bottom + 28)
    if (distance) {
      current.frame = requestAnimationFrame(() => {
        const before = current.tree.scrollTop
        current.tree.scrollTop += distance * 0.4
        if (before !== current.tree.scrollTop) update(current, x, y)
      })
    }
  }

  return {
    rows: useTreeRows(tree, mode, entries.size, preview?.source.id),
    ghost,
    preview,
    opened,
    start,
    handlers: {
      ref: tree,
      onPointerDownCapture() {
        dragged.current = false
      },
      onPointerMove(event: PointerEvent) {
        const current = drag.current
        if (!current || current.pointer !== event.pointerId) return
        if (!dragged.current && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5)
          return
        update(current, event.clientX, event.clientY)
      },
      onPointerUp(event: PointerEvent) {
        const current = drag.current
        if (!current || current.pointer !== event.pointerId) return
        if (dragged.current) update(current, event.clientX, event.clientY)
        cancel()
        if (current.drop) move(current.drop)
      },
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onClickCapture(event: React.MouseEvent) {
        if (dragged.current && event.detail) {
          event.preventDefault()
          event.stopPropagation()
        }
      },
    },
  }
}
