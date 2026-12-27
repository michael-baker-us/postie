import { useLayoutEffect, useState, type ReactNode, type RefObject } from 'react'
import type { Entry } from '../model'

// Keep folder wrappers intact for nesting, drop targets and tree lines. Consecutive
// offscreen requests share one spacer, measured in the same rem units as the rows.
export function useTreeRows(
  ref: RefObject<HTMLDivElement | null>,
  mode: 'sidebar' | 'runner',
  size: number,
  dragging?: string,
) {
  const large = size > 400
  const [range, setRange] = useState({ start: 0, end: 1800 })
  useLayoutEffect(() => {
    const host = ref.current
    if (!large || !host) return
    const update = () => {
      const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
      // Move the window in blocks, leaving a block above and below for scrolling.
      const block = 512
      const start = (Math.floor(host.scrollTop / scale / block) - 1) * block
      const end = start + 3 * block + Math.ceil(host.clientHeight / scale)
      setRange((old) => (old.start === start && old.end === end ? old : { start, end }))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(host)
    host.addEventListener('scroll', update)
    return () => {
      observer.disconnect()
      host.removeEventListener('scroll', update)
    }
  }, [ref, large])

  let offset = 0
  return function rows(
    nodes: Entry[],
    depth: number,
    render: (node: Entry, index: number) => ReactNode,
  ) {
    if (!large) return nodes.map(render)
    if (!depth) offset = 0
    else if (mode === 'sidebar' && !nodes.length) offset += 32 // Add request
    const result: ReactNode[] = []
    const height = mode === 'runner' ? 35 : 32
    let gap = 0
    function flush(index: number) {
      if (!gap) return
      result.push(<div aria-hidden="true" key={'gap:' + index} style={{ height: gap / 16 + 'rem' }} />)
      gap = 0
    }
    nodes.forEach((node, index) => {
      const start = offset
      offset += height
      if (mode === 'runner' ? node.item : !depth) offset += 3
      if (node.request && node.id !== dragging && (offset < range.start || start > range.end)) {
        gap += height
        return
      }
      flush(index)
      result.push(render(node, index))
    })
    flush(nodes.length)
    return result
  }
}
