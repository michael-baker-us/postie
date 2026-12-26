import { ChevronRight, Folder, GripVertical, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { flatten, type Entry } from './model'
import { moveTreeItem, useTreeDrag, type TreeDrop } from './treeDrag'

// Only the child arrays are edited. Keep payloads and scripts out of the copy.
function copyOrder(node: Entry): Entry {
  return node.item ? { id: node.id, name: node.name, item: node.item.map(copyOrder) } : node
}

export function useRunOrder(source?: Entry) {
  const [plan, setPlan] = useState<Entry>()
  const [collapsed, setCollapsed] = useState(new Set<string>())
  const [excluded, setExcluded] = useState(new Set<string>())
  const root = plan ?? source
  const requests = useMemo(() => flatten(root?.item ?? []).filter((i) => i.node.request), [root])
  const ids = new Set(requests.map((i) => i.node.id).filter((id) => !excluded.has(id)))

  function reset() {
    setPlan(undefined)
    setCollapsed(new Set())
    setExcluded(new Set())
  }

  function select(items: string[], checked: boolean) {
    const next = new Set(excluded)
    for (const id of items) checked ? next.delete(id) : next.add(id)
    setExcluded(next)
  }

  function move(drop: TreeDrop) {
    if (!root || drop.position === 'root') return
    const next = copyOrder(root)
    const path = moveTreeItem([next], drop)
    if (!path) return
    setPlan(next)
    const closed = new Set(collapsed)
    for (const folder of path) closed.delete(folder.id)
    setCollapsed(closed)
  }

  return {
    root,
    requests,
    ids,
    custom: !!plan,
    collapsed,
    setCollapsed,
    select,
    move,
    reset,
    resetOrder: () => setPlan(undefined),
  }
}

export function RunOrder({ order }: { order: ReturnType<typeof useRunOrder> }) {
  const { root, requests, ids, custom, collapsed, setCollapsed, select, move } = order
  const roots = useMemo(() => (root ? [root] : []), [root])
  const drag = useTreeDrag(roots, move, 'runner')
  if (!root)
    return (
      <div className="sequence">
        <p>Choose a collection or folder to run.</p>
      </div>
    )
  const numbers = new Map([...ids].map((id, i) => [id, i + 1]))
  const groups = new Map<string, string[]>()
  for (const { node, parents } of requests) {
    for (const parent of [root, ...parents]) {
      if (!groups.has(parent.id)) groups.set(parent.id, [])
      groups.get(parent.id)!.push(node.id)
    }
  }

  function groupCheck(node: Entry, name: string) {
    const items = groups.get(node.id) ?? []
    const count = items.filter((id) => ids.has(id)).length
    return (
      <>
        <input
          type="checkbox"
          aria-label={name}
          ref={(input) => {
            if (input) input.indeterminate = count > 0 && count < items.length
          }}
          checked={count > 0 && count === items.length}
          disabled={!items.length}
          onChange={(event) => select(items, event.target.checked)}
        />
        <span className="runCount">
          {count} / {items.length}
        </span>
      </>
    )
  }

  function rows(items: Entry[], depth = 0): React.ReactNode {
    return items.map((node, index) => {
      const { id, name, request, item } = node
      const open = !collapsed.has(id) || drag.opened.has(id)
      const method = request?.method
      return (
        <div
          key={id}
          className="treeItem"
          data-drop={drag.preview?.target?.id === id ? drag.preview.position : undefined}
          style={{ '--indent': 6 + depth * 18 + 'px' } as React.CSSProperties}
        >
          <div
            className={'runRow check' + (item ? ' runFolder' : '')}
            data-tree-id={id}
            data-dragging={drag.preview?.source.id === id || undefined}
            onPointerDown={(event) => drag.start(event, node)}
            onKeyDown={(event) => {
              if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
              event.preventDefault()
              const up = event.key === 'ArrowUp'
              const sibling = items[index + (up ? -1 : 1)]
              if (sibling) move({ source: id, target: sibling.id, position: up ? 'before' : 'after' })
            }}
          >
            <GripVertical className="runGrip" size={15} data-tip="Drag to reorder · Alt + ↑ / ↓" />
            {item ? (
              <>
                {groupCheck(node, 'Include ' + name)}
                <button
                  aria-expanded={open}
                  onClick={() => {
                    const next = new Set(collapsed)
                    if (open) next.add(id)
                    else next.delete(id)
                    setCollapsed(next)
                  }}
                >
                  <ChevronRight size={14} className={open ? 'rotated' : ''} />
                  <Folder size={15} />
                  <span data-tip={name}>{name}</span>
                </button>
              </>
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={ids.has(id)}
                    aria-label={method + ' ' + name}
                    onChange={(event) => select([id], event.target.checked)}
                  />
                  <b className={method}>{method}</b>
                  <span data-tip={name}>{name}</span>
                </label>
                <span className="runCount">{numbers.get(id) ?? '–'}</span>
              </>
            )}
          </div>
          {item && open && rows(item, depth + 1)}
        </div>
      )
    })
  }

  return (
    <div className="sequence">
      <div className="runOrderHead">
        {groupCheck(root, 'Select all requests')}
        <strong>Run order</strong>
        <button disabled={!custom} onClick={order.resetOrder}>
          <RotateCcw size={14} />
          Reset order
        </button>
      </div>
      <p>Drag requests or folders to reorder this run only.</p>
      <div className="scroll" {...drag.handlers}>
        {rows(root.item ?? [])}
        {!requests.length && <p>No requests to run.</p>}
      </div>
      <div className="treeDragPreview" ref={drag.ghost} aria-hidden="true">
        {drag.preview && (
          <>
            <strong>{drag.preview.source.name}</strong>
            <span>{drag.preview.label}</span>
          </>
        )}
      </div>
    </div>
  )
}
