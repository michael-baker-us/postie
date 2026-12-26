import type { Slot } from './tabGroups'

export const groupDelay = 280

export type Drop = {
  from: number
  last: number
  target: number
  after: boolean
  mode: 'move' | 'within' | 'join' | 'create'
  marker?: number
  pending: boolean
}

export type TabDrag = {
  pointer: number
  from: number
  last: number
  startX: number
  x: number
  shift: boolean
  row: DOMRect
  rects: DOMRect[]
  scroll: number
  frame?: number
  time?: number
  hover?: { index: number; since: number }
  preview?: Drop
}

// Scroll once per animation frame, independent of pointer event frequency.
// Keep a little room outside the strip for a pointer that overshoots an edge.
export function scrollTabs(row: HTMLElement, drag: TabDrag, now: number) {
  const edge = Math.min(44, drag.row.width / 4)
  const distance =
    Math.min(0, drag.x - drag.row.left - edge) + Math.max(0, drag.x - drag.row.right + edge)
  const elapsed = drag.time == null ? 16 : Math.min(32, now - drag.time)
  drag.time = now
  const speed = Math.min(1, Math.abs(distance) / edge)
  const before = row.scrollLeft
  if (distance) row.scrollLeft += Math.sign(distance) * Math.max(1, 0.85 * speed * speed * elapsed)
  return row.scrollLeft !== before
}

// Both the insertion marker and the drop use this decision. Tab rectangles
// stay still for the entire gesture, including when a group is collapsed.
export function tabDrop(
  drag: TabDrag,
  slots: Slot[],
  scroll: number,
  now: number,
  scrolling: boolean,
): Drop {
  const { from, last, rects, x, row, hover } = drag
  const local = Math.max(row.left, Math.min(x, row.right - 1)) + scroll - drag.scroll
  const hit = rects.findIndex((rect) => local < rect.right)
  const index = hit < 0 ? rects.length - 1 : hit
  const rect = rects[index]
  const fraction = (local - rect.left) / rect.width
  const origin = slots[from]
  const target = slots[index]
  const sameGroup = !!target.group && target.group === origin.group
  const canGroup =
    !drag.shift && !scrolling && !origin.header && !target.header && index !== from && !sameGroup

  // A wider exit zone prevents minor hand movement from restarting the hold.
  const margin = hover?.index === index ? 0.13 : 0.21
  if (!canGroup || fraction < margin || fraction > 1 - margin) drag.hover = undefined
  else if (hover?.index !== index) drag.hover = { index, since: now }

  const ready = drag.hover && now - drag.hover.since >= groupDelay
  const pending = !!drag.hover && !ready
  const base = { from, last, target: index, pending }
  if (index >= from && index <= last) return { ...base, after: false, mode: 'move' }

  // The center defaults to the direction of travel for a quick drop.
  // At a boundary both neighboring tabs point to the same insertion slot.
  const previous = drag.preview
  const threshold = index > from ? 0.42 : 0.58
  const slack = previous?.target === index ? (previous.after ? -0.035 : 0.035) : 0
  let after = fraction >= threshold + slack
  if (ready) return { ...base, after, mode: target.group ? 'join' : 'create' }
  if (target.header && !origin.header && !drag.shift && fraction > 0.15 && fraction < 0.85)
    return { ...base, after: false, mode: 'join' }

  let marker = index
  const within = sameGroup && !origin.header && !target.header
  if (target.group && !within) {
    const first = slots.findIndex((slot) => slot.group === target.group)
    const end = first + (target.group.collapsed ? 0 : target.group.tabs.length)
    if (index === first && fraction < 0.15) after = false
    else if (index === end && fraction > 0.85) after = true
    else after = from < first
    marker = after ? end : first
  }
  return { ...base, after, marker, mode: within ? 'within' : 'move' }
}
