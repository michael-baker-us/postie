import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const mac = navigator.platform.toLowerCase().includes('mac')
export const mod = mac ? 'Meta' : 'Control'
export const cmd = mod === 'Meta' ? '⌘' : 'Ctrl'
export const tooltipDelay = 500

// Custom footer hints and variable previews can be dismissed even before they open.
export function useTooltipDismiss(active: boolean, dismiss: () => void) {
  useEffect(() => {
    if (!active) return
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' || event.key === 'Tab') dismiss()
    }
    const blur = () => dismiss()
    window.addEventListener('keydown', keydown)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('blur', blur)
    }
  }, [active, dismiss])
}

function keycap(keys: string) {
  if (keys === 'ArrowUp') return '↑'
  if (keys === 'ArrowDown') return '↓'
  const primary = keys.split(' ')[0]
  return mac
    ? primary
        .replace('Meta+Shift+', '⇧⌘')
        .replace('Meta+', '⌘')
        .replace('Alt+', '⌥')
        .replace('Shift+', '⇧')
    : primary.replace('Control+', 'Ctrl+')
}

// One floating layer outside the scrolling panels. Empty data-tip uses the
// control's accessible name. Text buttons can provide a more specific hint.
export function ControlTooltip() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [, refresh] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    function listen<K extends keyof DocumentEventMap>(
      name: K,
      handler: (e: DocumentEventMap[K]) => void,
    ) {
      document.addEventListener(name, handler, options)
    }
    function target(node: EventTarget | null) {
      const control = node instanceof Element ? node.closest<HTMLElement>('[data-tip]') : null
      return control?.matches('[aria-haspopup="dialog"][aria-expanded="true"]') ? null : control
    }

    let timer: number | undefined
    function show(next: HTMLElement | null) {
      window.clearTimeout(timer)
      setAnchor(next)
    }
    const dismiss = () => show(null)
    listen('pointerover', (event) => {
      if (event.pointerType === 'touch' || event.buttons) return
      const next = target(event.target)
      if (next && next === target(event.relatedTarget)) return
      dismiss()
      if (!next) return
      timer = window.setTimeout(() => {
        if (next.isConnected && target(next) === next) show(next)
      }, tooltipDelay)
    })
    listen('pointerout', (event) => {
      if (target(event.target) !== target(event.relatedTarget)) dismiss()
    })
    listen('focusin', (event) => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) {
        show(target(event.target))
      }
    })
    listen('focusout', (event) => {
      const previous = target(event.target)
      if (previous) setAnchor((current) => (current === previous ? null : current))
    })
    function activate(event: MouseEvent) {
      // A visible toggle hint can update in place, but a quick click shouldn't open one.
      window.clearTimeout(timer)
      if (!target(event.target)?.hasAttribute('aria-pressed')) dismiss()
    }
    listen('pointerdown', activate)
    listen('click', activate)
    listen('keydown', (event) => {
      if (event.key === 'Escape' || event.key === 'Tab' || event.metaKey || event.ctrlKey) dismiss()
    })
    listen('scroll', dismiss)
    window.addEventListener('blur', dismiss, options)
    window.addEventListener('resize', dismiss, options)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  useLayoutEffect(() => {
    if (!anchor) return
    // Toggles and shortcuts can change while the pointer stays still.
    const changes = new MutationObserver(() => {
      if (anchor.hasAttribute('data-tip')) refresh((n) => n + 1)
      else setAnchor(null)
    })
    changes.observe(anchor, {
      attributeFilter: [
        'aria-pressed',
        'aria-label',
        'aria-description',
        'data-tip',
        'aria-keyshortcuts',
      ],
    })
    const size = new ResizeObserver(() => {
      if (!anchor.getClientRects().length) setAnchor(null)
    })
    size.observe(anchor)
    return () => {
      changes.disconnect()
      size.disconnect()
    }
  }, [anchor])

  useLayoutEffect(() => {
    const box = tip.current
    if (!anchor || !box) return
    const rect = anchor.getBoundingClientRect()
    const { width, height } = box.getBoundingClientRect()
    const center = rect.left + rect.width / 2
    const left = Math.max(8, Math.min(center - width / 2, innerWidth - width - 8))
    const below = rect.top < height + 17
    box.dataset.side = below ? 'bottom' : 'top'
    box.style.left = left + 'px'
    // A full-height divider may have no room for the hint above or below it.
    const top = below ? rect.bottom + 9 : rect.top - height - 9
    box.style.top = Math.min(top, innerHeight - height - 8) + 'px'
    box.style.setProperty('--arrow', Math.max(12, Math.min(center - left, width - 12)) + 'px')
  })

  if (!anchor) return null
  const label = anchor.dataset.tip || anchor.ariaLabel || anchor.ariaDescription
  const detail = !anchor.dataset.tip && anchor.ariaLabel && anchor.ariaDescription
  const keys = anchor.ariaKeyShortcuts
  const pressed = anchor.ariaPressed
  return (
    <div ref={tip} className="splitTip controlTip" role="tooltip">
      <strong>
        {label}
        {pressed === 'true' ? ' · On' : pressed === 'false' ? ' · Off' : ''}
      </strong>
      {keys && <kbd aria-hidden="true">{keycap(keys)}</kbd>}
      {detail && <div>{detail}</div>}
    </div>
  )
}
