import { useLayoutEffect, useRef } from 'react'
import type { Requests } from '../editor/useRequests'
import type { WorkspaceState } from '../workspace/useWorkspace'
import type { WorkspaceActions } from '../workspace/useWorkspaceActions'
import { runFooterShortcut } from './footerShortcuts'

export function useShortcuts(
  { dialog, close, closeTab, save, action, runner, specs }: WorkspaceActions,
  send: Requests['send'],
  changes: WorkspaceState['changes'],
  historyBlocked: boolean,
) {
  const footer = useRef<HTMLElement>(null)
  // Make shortcuts available on the first paint, even while the example response loads.
  useLayoutEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || changes.pending === 'restore') return
      if (e.key === 'F1' && !dialog) {
        e.preventDefault()
        action('help')
        return
      }
      if (e.key === 'Escape') {
        if (dialog) {
          e.preventDefault()
          close()
        } else if (
          runner.active &&
          !runner.pinned &&
          !runner.isLocked(runner.active.id) &&
          !document.querySelector('.tourCard')
        ) {
          e.preventDefault()
          closeTab(runner.active)
        }
        return
      }
      if (e.shiftKey || e.metaKey === e.ctrlKey) return
      if (dialog === 'search' && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const input = document.querySelector<HTMLInputElement>('header .search input')
        input?.focus()
        input?.select()
        return
      }
      if ((dialog === 'tabSettings' || dialog === 'paneLayout') && e.altKey) {
        const menu = document.getElementById('popup-' + dialog)
        if (menu) runFooterShortcut(e, menu)
        return
      }
      if (dialog) return
      if (e.altKey) {
        if (footer.current) runFooterShortcut(e, footer.current)
        return
      }
      switch (e.key.toLowerCase()) {
        case 'f': {
          // The body tab or toolbar can still have focus when starting a search.
          if (!(e.target instanceof Element)) return
          const search = e.target
            .closest(':is(.request, .response):not(.minimized)')
            ?.querySelector<HTMLButtonElement>('.bodySearchButton')
          if (!search) return
          search.click()
          break
        }
        case 's':
          if (specs.visible) break
          if (runner.visible) runner.saveButton.current?.click()
          else save()
          break
        case 'k':
          action('search')
          break
        case 'n':
          action('scratch')
          break
        case 'i':
          action('import')
          break
        case 'enter':
          if (specs.visible) break
          if (runner.visible) runner.runButton.current?.click()
          else send()
          break
        case ',':
          action('settings')
          break
        default:
          return
      }
      e.preventDefault()
    }
    function undoKeys(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey === e.ctrlKey || dialog) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && !(key === 'y' && e.ctrlKey && !e.shiftKey)) return
      const field = e.target
      if (!(field instanceof Element)) return
      // Leave temporary form/search fields and unapplied bulk text to their own editors.
      if (
        field.closest('.bulk, .cm-panels, .tabMenu, .crumbs input, .clearRows') ||
        (field.matches('input,textarea,[contenteditable=true]') &&
          !field.closest('.request, .requestHead'))
      )
        return
      e.preventDefault()
      e.stopPropagation()
      if (!historyBlocked && !changes.pending) changes.step(key === 'z' && !e.shiftKey ? 'undo' : 'redo')
    }
    document.addEventListener('keydown', undoKeys, true)
    // Let editors handle keys first, then claim Postie shortcuts before
    // VS Code's integrated browser forwards unhandled events from window.
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('keydown', keys)
      document.removeEventListener('keydown', undoKeys, true)
    }
  })

  return footer
}
