import { useLayoutEffect, useRef, type FocusEvent, type PointerEvent } from 'react'

// Wait for the pointer to settle, but follow keyboard navigation immediately.
export function useAppearancePreview<T>(preview: (value: T | undefined) => void) {
  const timer = useRef<number | undefined>(undefined)
  function cancel() {
    window.clearTimeout(timer.current)
  }
  useLayoutEffect(
    () => () => {
      cancel()
      preview(undefined)
    },
    [preview],
  )

  return (value: T) => ({
    onPointerEnter(event: PointerEvent) {
      if (event.pointerType === 'mouse') timer.current = window.setTimeout(() => preview(value), 180)
    },
    onPointerLeave: cancel,
    onFocus(event: FocusEvent) {
      if (event.currentTarget.matches(':focus-visible')) {
        cancel()
        preview(value)
      }
    },
    onBlur() {
      cancel()
      preview(undefined)
    },
  })
}
