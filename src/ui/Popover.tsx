import { X } from 'lucide-react'
import { useLayoutEffect, useRef, type ReactNode } from 'react'

const placement = {
  new: 'left',
  more: 'right',
  search: 'center',
  env: 'right',
  tabSettings: 'right',
  paneLayout: 'right',
  peek: 'right',
  workspace: 'left',
  local: 'right',
  shortcuts: 'right',
  themes: 'right',
  fonts: 'right',
  settings: 'right',
  requestSettings: 'left',
  code: 'right',
  snippets: 'left',
} as const
export type PopoverName = keyof typeof placement
export function isPopover(name: string): name is PopoverName {
  return Object.hasOwn(placement, name)
}

export function popoverTrigger(name: PopoverName, dialog: string, show: (name: string) => void) {
  const expanded = name === dialog
  return {
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': expanded,
    'aria-controls': expanded ? 'popup-' + name : undefined,
    onClick: () => show(expanded ? '' : name),
  }
}
export type Popup = (name: PopoverName) => Trigger
export type Trigger = ReturnType<typeof popoverTrigger>

export function Popover({
  name,
  title,
  close,
  children,
  anchor,
}: {
  name: PopoverName
  title: string
  close: () => void
  children: ReactNode
  anchor?: React.RefObject<HTMLElement | null>
}) {
  const ref = useRef<HTMLElement>(null)
  const dismiss = useRef(close)
  dismiss.current = close
  const choices = ['new', 'more', 'env', 'tabSettings', 'paneLayout'].includes(name)
  useLayoutEffect(() => {
    const panel = ref.current!
    const button =
      anchor?.current ?? document.querySelector<HTMLButtonElement>(`button[aria-controls="${panel.id}"]`)
    if (!button) return dismiss.current()
    const previous = document.activeElement
    const gap = 6,
      edge = 8
    const place = () => {
      if (!button.getClientRects().length) return dismiss.current()
      const rect = button.getBoundingClientRect()
      const width = panel.offsetWidth
      const align = placement[name]
      const left =
        align === 'center'
          ? rect.left + (rect.width - width) / 2
          : align === 'right'
            ? rect.right - width
            : rect.left
      panel.style.left = Math.max(edge, Math.min(left, innerWidth - width - edge)) + 'px'
      const above = rect.top - gap
      const below = rect.bottom + gap
      const up = above > innerHeight - below && innerHeight - below < 240
      panel.style.maxHeight = Math.max(0, (up ? above : innerHeight - below) - edge) + 'px'
      panel.style.top = up ? 'auto' : below + 'px'
      panel.style.bottom = up ? innerHeight - above + 'px' : 'auto'
    }
    place()
    const focus =
      anchor?.current?.querySelector('input') ??
      panel.querySelector<HTMLElement>('[aria-current="true"]') ??
      panel.querySelector<HTMLElement>('.choices button:enabled, input[type="search"]') ??
      panel
    focus.focus({ preventScroll: true })
    if (focus.hasAttribute('aria-current')) focus.scrollIntoView({ block: 'nearest' })

    const outside = (event: Event) => {
      const target = event.target as Node
      if (!panel.contains(target) && !button.contains(target)) dismiss.current()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return
      // A nested dropdown handles Escape first. Inline search results belong to this panel.
      if (panel.querySelector(':popover-open')) return
      event.preventDefault()
      dismiss.current()
      if (anchor?.current?.contains(previous)) {
        focus.blur()
        return
      }
      const origin =
        previous instanceof HTMLElement && previous !== document.body && previous.isConnected
          ? previous
          : anchor
            ? undefined
            : button
      origin?.focus({ preventScroll: true })
    }
    const controller = new AbortController()
    const options = { capture: true, signal: controller.signal }
    document.addEventListener('pointerdown', outside, options)
    document.addEventListener('focusin', outside, options)
    document.addEventListener('keydown', escape, options)
    window.addEventListener('resize', place, options)
    document.addEventListener(
      'scroll',
      (event) => {
        if (event.target instanceof Element && event.target.contains(button)) place()
      },
      options,
    )
    const observer = new ResizeObserver(place)
    observer.observe(button)
    observer.observe(panel)
    return () => {
      controller.abort()
      observer.disconnect()
    }
  }, [name, anchor])

  return (
    <section
      id={'popup-' + name}
      role={anchor ? 'region' : 'dialog'}
      aria-label={title}
      ref={ref}
      tabIndex={-1}
      className={'popover popover-' + name}
      onKeyDown={(event) => {
        if (
          (!choices && name !== 'fonts') ||
          !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)
        )
          return
        event.preventDefault()
        const buttons = [
          ...event.currentTarget.querySelectorAll<HTMLButtonElement>('.choices button:enabled'),
        ]
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const index =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (current + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length
        buttons[index]?.focus()
      }}
    >
      {!choices && name !== 'search' && (
        <div className="modalTitle">
          <strong>{title}</strong>
          <div className="spacer" />
          <button data-tip="" aria-label="Close" onClick={close}>
            <X size={16} />
          </button>
        </div>
      )}
      {children}
    </section>
  )
}
