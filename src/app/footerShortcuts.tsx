import { useCallback, useEffect, useState, type FocusEvent, type PointerEvent } from 'react'
import { tooltipDelay, useTooltipDismiss } from '../ui/ControlTooltip'

const mac = navigator.platform.toLowerCase().includes('mac')

function shortcut(key: number | 'T' | 'F', label: string) {
  return {
    label,
    code: typeof key === 'number' ? 'Digit' + key : 'Key' + key,
    aria: (mac ? 'Meta' : 'Control') + '+Alt+' + key,
    keys: (mac ? '⌘⌥' : 'Ctrl+Alt+') + key,
  }
}

// Keep the numbers fixed even when the sidebar controls are hidden.
export const footerShortcuts = {
  sidebar: shortcut(1, 'Cycle sidebar and navigation rail'),
  view: shortcut(2, 'Cycle collection tree view'),
  preview: shortcut(3, 'Toggle Keep tabs open'),
  sharing: shortcut('T', 'Share tabs across rail sections'),
  grouping: shortcut(4, 'Cycle tab grouping'),
  console: shortcut(5, 'Toggle console'),
  orientation: shortcut(6, 'Switch split orientation'),
  ratio: shortcut(7, 'Switch between 50/50 and previous split'),
  workspace: shortcut(8, 'Local workspace details'),
  shortcuts: shortcut(9, 'Keyboard shortcuts'),
  fonts: shortcut('F', 'Choose fonts'),
  size: shortcut(0, 'Cycle app size'),
}
export type FooterAction = keyof typeof footerShortcuts

// Footer hints have custom layouts, but share the same hover and dismissal rules.
export function useFooterTooltip() {
  const [hint, setHint] = useState<FooterAction>()
  const [pending, setPending] = useState<{ action: FooterAction; anchor: Element }>()
  const show = useCallback((action?: FooterAction) => {
    setPending(undefined)
    setHint(action)
  }, [])
  useTooltipDismiss(!!pending || !!hint, show)
  useEffect(() => {
    if (!pending) return
    const timer = window.setTimeout(() => {
      show(pending.anchor.isConnected ? pending.action : undefined)
    }, tooltipDelay)
    return () => window.clearTimeout(timer)
  }, [pending, show])

  function triggers(action: FooterAction) {
    return {
      onPointerEnter(event: PointerEvent) {
        if (event.pointerType === 'touch' || event.buttons || hint === action) return
        setPending({ action, anchor: event.currentTarget })
      },
      onPointerLeave: () => show(),
      onFocus(event: FocusEvent) {
        if (event.target.matches(':focus-visible')) show(action)
      },
      onBlur: () => show(),
    }
  }
  return { hint, show, triggers }
}

export function ShortcutKey({ action }: { action: FooterAction }) {
  return <kbd aria-hidden="true">{footerShortcuts[action].keys}</kbd>
}

export function runFooterShortcut(event: KeyboardEvent, controls: HTMLElement) {
  if (event.ctrlKey && event.getModifierState('AltGraph')) return
  // Option can change the character produced by a number key on macOS.
  const binding = Object.values(footerShortcuts).find((shortcut) => shortcut.code === event.code)
  if (!binding) return
  // Use the actual button so unavailable controls and three-way actions
  // behave exactly as they do when clicked, without moving editor focus.
  const button = controls.querySelector<HTMLButtonElement>(
    'button[aria-keyshortcuts="' + binding.aria + '"]',
  )
  if (!button || button.disabled) return
  event.preventDefault()
  if (!event.repeat) button.click()
}
