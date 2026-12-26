const mac = navigator.platform.toLowerCase().includes('mac')

function shortcut(digit: number, label: string) {
  return {
    label,
    code: 'Digit' + digit,
    aria: (mac ? 'Meta' : 'Control') + '+Alt+' + digit,
    keys: (mac ? '⌘⌥' : 'Ctrl+Alt+') + digit,
  }
}

// Keep the numbers fixed even when the sidebar controls are hidden.
export const footerShortcuts = {
  sidebar: shortcut(1, 'Toggle sidebar'),
  view: shortcut(2, 'Cycle collection tree view'),
  preview: shortcut(3, 'Toggle Keep tabs open'),
  grouping: shortcut(4, 'Cycle tab grouping'),
  console: shortcut(5, 'Toggle console'),
  orientation: shortcut(6, 'Switch split orientation'),
  ratio: shortcut(7, 'Switch between 50/50 and previous split'),
  workspace: shortcut(8, 'Local workspace details'),
  shortcuts: shortcut(9, 'Keyboard shortcuts'),
}
export type FooterAction = keyof typeof footerShortcuts

export function ShortcutKey({ action }: { action: FooterAction }) {
  return <kbd aria-hidden="true">{footerShortcuts[action].keys}</kbd>
}

export function runFooterShortcut(event: KeyboardEvent, footer: HTMLElement) {
  if (event.ctrlKey && event.getModifierState('AltGraph')) return
  // Option can change the character produced by a number key on macOS.
  const binding = Object.values(footerShortcuts).find((shortcut) => shortcut.code === event.code)
  if (!binding) return
  // Use the actual button so unavailable controls and three-way actions
  // behave exactly as they do when clicked, without moving editor focus.
  const button = footer.querySelector<HTMLButtonElement>(
    'button[aria-keyshortcuts="' + binding.aria + '"]',
  )
  if (!button || button.disabled) return
  event.preventDefault()
  if (!event.repeat) button.click()
}
