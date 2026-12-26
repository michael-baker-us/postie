import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { flatten, type Entry, type Info } from './model'

type Position = 'before' | 'after' | 'inside'
export type TreeDrop = { source: string; target: string; position: Position }

function valid(source: Info, target: Info, position: Position) {
  if (source.node === target.node || target.parents.includes(source.node)) return false
  if (position === 'inside') return !!source.parents.length && !!target.node.item
  return !!source.parents.length === !!target.parents.length
}

// Resolve IDs again against the workspace copy being saved, never the rendered
// (potentially filtered) set of siblings. Return the new parent path on success.
export function moveTreeItem(roots: Entry[], drop: TreeDrop): Entry[] | undefined {
  const nodes = flatten(roots)
  const source = nodes.find(({ node }) => node.id === drop.source)
  const target = nodes.find(({ node }) => node.id === drop.target)
  if (!source || !target || !valid(source, target, drop.position)) return
  const path = drop.position === 'inside' ? [...target.parents, target.node] : target.parents
  const from = source.parents.at(-1)?.item ?? roots
  const to = path.at(-1)?.item ?? roots
  const previous = from.indexOf(source.node)
  let index =
    drop.position === 'inside' ? to.length : to.indexOf(target.node) + Number(drop.position === 'after')
  if (from === to && previous < index) index--
  if (from === to && previous === index) return
  from.splice(previous, 1)
  to.splice(index, 0, source.node)
  return path
}

type Drag = {
  pointer: number
  x: number
  y: number
  source: Info
  entries: Map<string, Info>
  roots: Entry[]
  tree: HTMLElement
  frame?: number
  timer?: number
  drop?: TreeDrop
}
type Preview = { source: Entry; target?: Entry; position?: Position }

function dropAt(drag: Drag, x: number, y: number) {
  const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-tree-id]')
  if (!row || !drag.tree.contains(row)) return
  const { source, entries } = drag
  let target = entries.get(row.dataset.treeId!)
  if (!target) return
  const rect = row.getBoundingClientRect()
  const fraction = (y - rect.top) / rect.height
  let position: Position = fraction < 0.5 ? 'before' : 'after'
  if (!source.parents.length && target.parents.length) {
    // Dropping a collection over an expanded subtree moves the whole branch.
    target = entries.get(target.parents[0].id)!
    position = 'after'
  } else if (
    source.parents.length &&
    target.node.item &&
    (!target.parents.length ||
      row.classList.contains('add-empty') ||
      (fraction > 0.23 && fraction < 0.77))
  ) {
    position = 'inside'
  } else if (Math.abs(fraction - 0.5) < 0.12 && source.parents.at(-1) === target.parents.at(-1)) {
    const siblings = source.parents.at(-1)?.item ?? drag.roots
    position = siblings.indexOf(source.node) < siblings.indexOf(target.node) ? 'after' : 'before'
  }
  if (!valid(source, target, position)) return
  return { target: target.node, position, collapsed: row.getAttribute('aria-expanded') === 'false' }
}

export function useTreeDrag(roots: Entry[], move: (drop: TreeDrop) => void) {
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
      if (event.key === 'Escape') cancel()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [roots])

  function start(event: PointerEvent<HTMLElement>, node: Entry) {
    if (event.button !== 0 || !event.isPrimary) return
    dragged.current = false
    if ((event.target as Element).closest('button')) return
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      source: entries.get(node.id)!,
      entries,
      roots,
      tree: tree.current!,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function update(current: Drag, x: number, y: number) {
    const hit = dropAt(current, x, y)
    const { source, drop } = current
    const bounds = current.tree.getBoundingClientRect()
    if (ghost.current) {
      const left = Math.max(6, Math.min(Math.max(bounds.right + 8, x + 14), window.innerWidth - 242))
      const top = Math.max(6, Math.min(y - 24, window.innerHeight - 62))
      ghost.current.style.transform = `translate3d(${left}px,${top}px,0)`
    }
    if (!dragged.current || drop?.target !== hit?.target.id || drop?.position !== hit?.position) {
      dragged.current = true
      clearTimeout(current.timer)
      current.drop = hit && { source: source.node.id, target: hit.target.id, position: hit.position }
      setPreview({ source: source.node, target: hit?.target, position: hit?.position })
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
