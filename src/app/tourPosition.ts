import type { TourStep } from './tourSteps'

export function targetFor(step: TourStep) {
  return visible(step.target) ?? visible(step.fallback)
}

export function visible(selector?: string) {
  if (!selector) return
  const el = document.querySelector<HTMLElement>(selector)
  if (!el || el.closest('.minimized')) return
  const rect = el.getBoundingClientRect()
  const clip = el.closest('.treeview, .openTabs')?.getBoundingClientRect()
  if (
    clip &&
    (rect.bottom <= clip.top ||
      rect.top >= clip.bottom ||
      rect.right <= clip.left ||
      rect.left >= clip.right)
  )
    return
  if (
    rect.width &&
    rect.height &&
    rect.right > 0 &&
    rect.left < innerWidth &&
    rect.bottom > 0 &&
    rect.top < innerHeight
  )
    return el
}

// Anchor to the actual control, including after a pane resize or a change of UI scale.
export function position(
  card: HTMLElement,
  ring: HTMLElement,
  peer: HTMLElement,
  shade: HTMLElement,
  step?: TourStep,
) {
  const target = step && targetFor(step)
  const related = visible(step?.related)
  // Cut both controls out of the same dimmer, keeping them equally bright.
  let path = `M0 0H${innerWidth}V${innerHeight}H0Z`
  function highlight(box: HTMLElement, el?: HTMLElement) {
    box.hidden = !el
    if (!el) return
    const r = el.getBoundingClientRect()
    Object.assign(box.style, {
      left: r.left - 4 + 'px',
      top: r.top - 4 + 'px',
      width: r.width + 8 + 'px',
      height: r.height + 8 + 'px',
    })
    path += `M${r.left - 2} ${r.top - 2}H${r.right + 2}V${r.bottom + 2}H${r.left - 2}Z`
    return r
  }
  const r = highlight(ring, target)
  const other = highlight(peer, related)
  shade.hidden = !target
  shade.style.clipPath = `path(evenodd, "${path}")`

  const w = card.offsetWidth,
    h = card.offsetHeight
  const bound = (value: number, max: number) => Math.max(10, Math.min(value, max - 10))
  const x = (innerWidth - w) / 2,
    y = (innerHeight - h) / 2
  let left = x,
    top = y
  if (target && r) {
    left = r.left + (r.width - w) / 2
    top = r.bottom + 18
    if (top + h > innerHeight - 10) {
      if (r.top >= h + 28) {
        // Reserve space for footer hints before they open so hovering never moves the guide.
        const footer = target.closest('footer')
        top = r.top - h - (footer ? 4 * footer.offsetHeight : 18)
      } else {
        top = r.top + (r.height - h) / 2
        left = r.left > x ? r.left - w - 18 : r.right + 18
      }
    }
  }
  // Leave the URL editable and the sidebar usable while following a tab or an edit.
  if (target?.closest('.tabRows') || step?.history) {
    const url = document.querySelector('.sendbar')?.getBoundingClientRect()
    if (url && url.bottom + h + 28 < innerHeight) top = Math.max(top, url.bottom + 18)
  }
  const tree = other ?? (target?.closest('aside') ? r : undefined)
  if (tree) {
    if (tree.right + w + 28 < innerWidth) left = Math.max(left, tree.right + 18)
    else if (tree.bottom + h + 64 < innerHeight) top = innerHeight - h - 48
    else if (tree.top > h + 28) top = Math.min(top, tree.top - h - 18)
  }
  card.style.left = bound(left, innerWidth - w) + 'px'
  card.style.top = bound(top, innerHeight - h) + 'px'
}
