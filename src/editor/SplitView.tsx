import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react'
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'

type Pane = 'request' | 'response'
type Direction = 'horizontal' | 'vertical'
type Position = { size?: number; hidden?: Pane }
type Drag = {
  pointer: number
  start: number
  offset: number
  length: number
  strip: boolean
  moved: boolean
}
export type SplitPreview = { drag?: Position }
// Expanded splits use a percentage. A collapsed split also needs the size
// to restore when the user clicks the labeled strip.
export type ManualSplit = number | { hidden: Pane; size?: number }
export type SplitState = Position & { manual?: ManualSplit }
// Older versions stored independent settings for the two orientations.
export type LegacySplitSizes = Partial<Record<Direction, number>> & {
  hidden?: Partial<Record<Direction, Pane>>
  manual?: Partial<Record<Direction, number>>
}
export type Layout = {
  direction: Direction
  position: Position
  stackedDefault: number
  setStackedDefault: (ratio: number) => void
  preview: RefObject<((value: SplitPreview) => void) | null>
  change: (position: Position) => void
}

export function requestPercent({ hidden, size }: Position) {
  return hidden === 'request' ? 0 : hidden === 'response' ? 100 : size
}

export function updateSplit(previous: SplitState, position: Position): SplitState {
  const { size, hidden, manual } = previous
  if (position.hidden || position.size == null) return { ...position, manual }
  if (Math.round(position.size) !== 50) return { ...position, manual: position.size }

  // Going to 50/50 must remember which pane was hidden, even if the
  // divider was already centered before the collapse.
  if (hidden) return { ...position, manual: { hidden, size } }
  const fallback = size != null && Math.round(size) !== 50 ? size : undefined
  return { ...position, manual: manual ?? fallback }
}

function positionAt(offset: number, length: number, size?: number): Position {
  const snap = Math.min(54, length / 4)
  if (offset <= snap) return { size, hidden: 'request' }
  if (offset >= length - snap) return { size, hidden: 'response' }
  const sizePercent = (100 * offset) / length
  return { size: Math.round(sizePercent) === 50 ? 50 : sizePercent }
}

export function PaneTabs({ request, children }: { request?: boolean; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tabs = row.current!
    const observer = new ResizeObserver(() => {
      const active = tabs.querySelector<HTMLElement>('.active')
      if (!active || !tabs.clientWidth || tabs.scrollWidth <= tabs.clientWidth) return
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
    observer.observe(tabs)
    return () => observer.disconnect()
  }, [])
  return (
    <div
      ref={row}
      className={request ? 'tabs reqTabs' : 'tabs'}
      onWheel={(event) => {
        if (event.deltaY && !event.deltaX) event.currentTarget.scrollLeft += event.deltaY
      }}
    >
      {children}
    </div>
  )
}

export function SplitView({
  layout,
  response,
  children,
}: {
  layout: Layout
  response?: ReactNode
  children: ReactNode
}) {
  const { direction, position, change, setStackedDefault } = layout
  const vertical = direction === 'vertical'
  const host = useRef<HTMLDivElement>(null)
  const request = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const clicks = useRef(0)
  const [preview, show] = useState<Position>()
  const currentPosition = preview ?? position
  const { size, hidden } = currentPosition
  const percent = requestPercent(currentPosition)
  const dimension = vertical ? 'width' : 'height'
  const report = layout.preview
  // Keep drag feedback local to the panes and footer without re-rendering the workspace.
  useLayoutEffect(() => {
    const panes = host.current
    const first = request.current
    if (preview || size != null || hidden || vertical || !panes || !first) {
      report.current?.({ drag: preview })
      return
    }
    report.current?.({})
    // The default stacked height is clamped in CSS on short and tall screens.
    const measure = () => {
      const height = panes.getBoundingClientRect().height
      if (!height) return
      setStackedDefault((100 * first.getBoundingClientRect().height) / height)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panes)
    observer.observe(first)
    return () => observer.disconnect()
  }, [report, setStackedDefault, preview, size, hidden, vertical, !!response])
  useLayoutEffect(
    () => () => {
      report.current?.({})
    },
    [report],
  )

  function start(e: PointerEvent<HTMLElement>, strip = false) {
    if (e.button !== 0 || drag.current) return
    const panes = host.current!.getBoundingClientRect()
    const start = vertical ? e.clientX : e.clientY
    drag.current = {
      pointer: e.pointerId,
      start,
      offset: strip
        ? start - (vertical ? panes.left : panes.top)
        : request.current!.getBoundingClientRect()[dimension],
      length: panes[dimension],
      strip,
      moved: false,
    }
    // The strip disappears as soon as its pane reopens. Capture on the stable
    // container so the pointer can keep moving, even outside the editor.
    const target = strip ? host.current! : e.currentTarget
    target.setPointerCapture(e.pointerId)
  }
  function dragPosition(current: Drag, e: PointerEvent) {
    const delta = (vertical ? e.clientX : e.clientY) - current.start
    if (!current.moved && Math.abs(delta) < 3) return
    current.moved = true
    return positionAt(current.offset + delta, current.length, position.size)
  }
  function move(e: PointerEvent) {
    const current = drag.current
    if (current?.pointer === e.pointerId) show(dragPosition(current, e))
  }
  function finish(e: PointerEvent) {
    const current = drag.current
    if (current?.pointer !== e.pointerId) return
    drag.current = null
    show(undefined)
    if (e.type !== 'pointerup') {
      clicks.current = 0
      return
    }
    // A fast release may land beyond the last pointermove.
    const next = dragPosition(current, e)
    // Browsers can also dispatch dblclick after a drag. Only two clicks should reset.
    clicks.current = next || current.strip ? 0 : clicks.current + 1
    if (next) change(next)
    else if (current.strip) change({ size })
  }
  function paneControl(pane: Pane) {
    const isRequest = pane === 'request'
    if (hidden !== pane) {
      const Collapse = isRequest ? ChevronUp : ChevronDown
      return (
        <button
          className="collapse"
          data-tip=""
          aria-label={'Collapse ' + pane}
          onClick={() => change({ size, hidden: pane })}
        >
          <Collapse />
        </button>
      )
    }
    const Arrow = vertical
      ? isRequest
        ? ChevronRight
        : ChevronLeft
      : isRequest
        ? ChevronDown
        : ChevronUp
    return (
      <button
        className="paneStrip"
        data-tip=""
        aria-label={'Expand ' + pane}
        onPointerDown={(e) => start(e, true)}
        onClick={(e) => {
          if (e.detail === 0) change({ size })
        }}
      >
        <Arrow size={16} />
        <span>{isRequest ? 'Request' : 'Response'}</span>
      </button>
    )
  }
  if (!response)
    return (
      <div className="panes">
        <div className="request full">{children}</div>
      </div>
    )

  return (
    <div
      ref={host}
      className={'panes ' + direction + (preview ? ' dragging' : '')}
      style={{ '--req': size == null ? undefined : size + '%' } as CSSProperties}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
    >
      <div ref={request} className={'request' + (hidden === 'request' ? ' minimized' : '')}>
        {children}
        {paneControl('request')}
      </div>
      <div
        className="handle"
        role="separator"
        aria-label="Resize request and response"
        aria-orientation={direction}
        aria-valuenow={percent == null ? undefined : Math.round(percent)}
        tabIndex={0}
        data-tip=""
        aria-description="Drag to resize or double-click to reset"
        onPointerDown={(e) => start(e)}
        onDoubleClick={() => {
          if (clicks.current >= 2) change({})
        }}
        onKeyDown={(e) => {
          const back = vertical ? 'ArrowLeft' : 'ArrowUp'
          const forward = vertical ? 'ArrowRight' : 'ArrowDown'
          if (e.key === 'Home' || e.key === 'End')
            change({ size, hidden: e.key === 'Home' ? 'request' : 'response' })
          else if (e.key === 'Enter') change({})
          else if (e.key === back || e.key === forward) {
            const extent = host.current!.getBoundingClientRect()[dimension]
            const offset = request.current!.getBoundingClientRect()[dimension]
            const step = Math.max(26, extent * 0.03)
            change(positionAt(offset + (e.key === back ? -step : step), extent, size))
          } else return
          e.preventDefault()
        }}
      />
      <div
        className={'response' + (hidden === 'response' ? ' minimized' : '')}
        onDoubleClick={(e) => {
          const target = e.target as Element
          if (target.closest('.responseHeader') && !target.closest('button'))
            change({ size, hidden: 'response' })
        }}
      >
        <div className="responseContent">{response}</div>
        {paneControl('response')}
      </div>
    </div>
  )
}
