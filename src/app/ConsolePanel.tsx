import { X } from 'lucide-react'
import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'

export const consoleMinimum = 80
export function consoleSize(height: number | null, maximum: number) {
  return Math.min(maximum, Math.max(consoleMinimum, Math.round(height ?? window.innerHeight * 0.28)))
}

type Drag = { pointer: number; start: number; height: number }

export function ConsolePanel({
  tabStrip,
  maximum,
  setMaximum,
  height,
  resize,
  close,
  clear,
  children,
}: {
  maximum: number
  setMaximum: (value: number) => void
  tabStrip: RefObject<HTMLDivElement | null>
  height: number | null
  resize: (height: number | null) => void
  close: () => void
  clear: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [preview, setPreview] = useState<number>()
  useLayoutEffect(() => {
    function measure() {
      const bottom = panel.current!.getBoundingClientRect().bottom
      setMaximum(Math.max(0, bottom - tabStrip.current!.getBoundingClientRect().bottom))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(tabStrip.current!)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [tabStrip, setMaximum])

  // Only commit a completed resize. A close gesture or a smaller window
  // must leave the user's previous height available for the next open.
  const clamp = (size: number) => consoleSize(size, maximum)
  const saved = consoleSize(height, maximum)
  const closing = preview === 0
  const size = closing ? 34 : (preview ?? saved)

  function dragHeight(current: Drag, event: PointerEvent<HTMLDivElement>) {
    const delta = current.start - event.clientY
    if (Math.abs(delta) < 3) return
    const next = current.height + delta
    return next <= 54 ? 0 : clamp(next)
  }
  function cancel() {
    drag.current = null
    setPreview(undefined)
  }

  return (
    <div
      ref={panel}
      className={'console' + (preview != null ? ' dragging' : '')}
      style={{ height: size }}
    >
      <div
        className="handle"
        role="separator"
        tabIndex={0}
        aria-label="Resize console"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={maximum}
        aria-valuenow={preview ?? saved}
        aria-valuetext={closing ? 'Release to close' : size + ' pixels'}
        aria-controls="console-logs"
        data-tip=""
        aria-description="Drag to resize or double-click to reset"
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return
          drag.current = { pointer: event.pointerId, start: event.clientY, height: saved }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (drag.current?.pointer === event.pointerId) setPreview(dragHeight(drag.current, event))
        }}
        onPointerUp={(event) => {
          if (drag.current?.pointer !== event.pointerId) return
          const value = dragHeight(drag.current, event)
          cancel()
          if (value === 0) close()
          else if (value != null) resize(value)
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onDoubleClick={() => resize(null)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp') resize(clamp(saved + 24))
          else if (event.key === 'ArrowDown') resize(clamp(saved - 24))
          else if (event.key === 'Enter') resize(null)
          else if (event.key === 'End') resize(maximum)
          else if (event.key === 'Home') close()
          else return
          event.preventDefault()
        }}
      />
      <div className="consoleTitle">
        <strong>Postie Console</strong>
        <div className="spacer" />
        {closing ? (
          <span>Release to close</span>
        ) : (
          <>
            <button onClick={clear}>Clear</button>
            <button data-tip="" aria-label="Close console" onClick={close}>
              <X />
            </button>
          </>
        )}
      </div>
      <div id="console-logs" className="scroll">
        {children}
      </div>
    </div>
  )
}
