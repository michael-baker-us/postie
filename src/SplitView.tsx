import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Columns2, Rows2 } from 'lucide-react'
import { footerShortcuts, ShortcutKey } from './footerShortcuts'

type Pane = 'request' | 'response'
type Direction = 'horizontal' | 'vertical'
type Position = { size?: number; hidden?: Pane }
type SplitPreview = { drag?: Position; defaultSize?: number }
// Expanded splits use a percentage. A collapsed split also needs the size
// to restore when the user clicks the labeled strip.
type ManualSplit = number | { hidden: Pane; size?: number }
export type SplitState = Position & { manual?: ManualSplit }
// Older versions stored independent settings for the two orientations.
export type LegacySplitSizes = Partial<Record<Direction, number>> & {
  hidden?: Partial<Record<Direction, Pane>>
  manual?: Partial<Record<Direction, number>>
}
export type Layout = {
  direction: Direction
  position: Position
  stackedDefault: RefObject<number>
  preview: RefObject<((value: SplitPreview) => void) | null>
  change: (position: Position) => void
}

function requestPercent({ hidden, size }: Position) {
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

type Control = 'orientation' | 'ratio'

export function SplitControls({
  layout,
  manual,
  toggleLayout,
}: {
  layout: Layout
  manual?: ManualSplit
  toggleLayout: () => void
}) {
  const { direction, change } = layout
  const [{ drag, defaultSize }, setPreview] = useState<SplitPreview>({})
  useImperativeHandle(layout.preview, () => setPreview, [])
  const [hovered, setHovered] = useState<Control>()
  const [focused, setFocused] = useState<Control>()
  const [clicked, setClicked] = useState<Control>()
  const timer = useRef<number | undefined>(undefined)
  const tip = drag ? 'ratio' : (hovered ?? focused ?? clicked)
  const showTip = !!tip
  useEffect(() => {
    if (!showTip) return
    function dismiss(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setHovered(undefined)
      setFocused(undefined)
      setClicked(undefined)
    }
    window.addEventListener('keydown', dismiss)
    return () => {
      window.removeEventListener('keydown', dismiss)
      window.clearTimeout(timer.current)
    }
  }, [showTip])
  const position = drag ?? layout.position
  const vertical = direction === 'vertical'
  const orientationLabel = vertical ? 'Switch to stacked view' : 'Switch to side-by-side view'
  const even = !position.hidden && (position.size == null ? vertical : Math.round(position.size) === 50)
  const disabled = even && manual == null && vertical
  const restore = typeof manual === 'number' ? { size: manual } : (manual ?? {})
  const percent = Math.round(requestPercent(restore) ?? 36)
  const label = disabled
    ? 'Drag the divider to set a custom split'
    : !even
      ? 'Split evenly (50/50)'
      : manual == null
        ? 'Restore default split'
        : 'Restore custom split (' + percent + '/' + (100 - percent) + ')'
  const ratio = requestPercent(position) ?? defaultSize ?? (vertical ? 50 : 36)
  const rounded = Math.round(ratio)
  // Leave a visible strip in the icon even when a pane is collapsed.
  const width = Math.max(1, Math.min(11, (12 * ratio) / 100))
  function hints(control: Control) {
    return {
      onPointerEnter(event: PointerEvent) {
        if (event.pointerType !== 'touch') setHovered(control)
      },
      onPointerLeave: () => setHovered(undefined),
      onFocus(event: FocusEvent) {
        if (event.target.matches(':focus-visible')) {
          setHovered(undefined)
          setFocused(control)
        }
      },
      onBlur() {
        setFocused(undefined)
        setClicked(undefined)
      },
    }
  }
  function feedback(control: Control) {
    setClicked(control)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setClicked(undefined), 1200)
  }
  return (
    <div className="layoutButtons" role="group" aria-label="Request and response layout">
      <div className="orientationToggle" {...hints('orientation')}>
        <button
          aria-label={orientationLabel}
          aria-keyshortcuts={footerShortcuts.orientation.aria}
          aria-describedby={tip === 'orientation' ? 'split-orientation' : undefined}
          onClick={() => {
            toggleLayout()
            feedback('orientation')
          }}
        >
          {vertical ? <Columns2 size={16} /> : <Rows2 size={16} />}
        </button>
        {tip === 'orientation' && (
          <div role="tooltip" id="split-orientation" className="splitTip">
            <strong>{vertical ? 'Vertical split' : 'Horizontal split'}</strong>
            <ShortcutKey action="orientation" />
            <div aria-hidden="true">{orientationLabel}</div>
          </div>
        )}
      </div>
      <div className="splitToggle" {...hints('ratio')}>
        <button
          className={drag ? 'resizing' : undefined}
          aria-label={label}
          aria-keyshortcuts={footerShortcuts.ratio.aria}
          aria-describedby={tip === 'ratio' ? 'split-ratio' : undefined}
          disabled={disabled}
          onClick={() => {
            change(even ? restore : { size: 50 })
            feedback('ratio')
          }}
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <g transform={vertical ? undefined : 'rotate(90 8 8)'}>
              <rect x="1" y="2" width={width} height="12" rx="1.25" />
              <rect x={3 + width} y="2" width={12 - width} height="12" rx="1.25" />
            </g>
          </svg>
        </button>
        {tip === 'ratio' && (
          <div role="tooltip" id="split-ratio" className="splitTip">
            <div className="splitRatio">
              <span>
                Request <strong>{rounded}%</strong>
              </span>
              <span>
                Response <strong>{100 - rounded}%</strong>
              </span>
            </div>
            <div className="splitMeter" aria-hidden="true">
              <div style={{ width: rounded + '%' }} />
            </div>
            {!drag && (
              <div className="splitAction" aria-hidden="true">
                {label}
                <ShortcutKey action="ratio" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Keep the expanded size when the divider snaps to an edge. Clicking the
// collapsed pane can then restore the position from before the drag.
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
  const { direction, position, change, stackedDefault } = layout
  const vertical = direction === 'vertical'
  const host = useRef<HTMLDivElement>(null)
  const request = useRef<HTMLDivElement>(null)
  const drag = useRef<{
    pointer: number
    start: number
    offset: number
    length: number
    strip: boolean
    next?: Position
  } | null>(null)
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
    // The default stacked height is clamped in CSS on short and tall screens.
    const measure = () => {
      const height = panes.getBoundingClientRect().height
      if (!height) return
      stackedDefault.current = (100 * first.getBoundingClientRect().height) / height
      report.current?.({ defaultSize: stackedDefault.current })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panes)
    observer.observe(first)
    return () => observer.disconnect()
  }, [report, stackedDefault, preview, size, hidden, vertical, !!response])
  useLayoutEffect(
    () => () => {
      report.current?.({})
    },
    [report],
  )

  function start(e: PointerEvent<HTMLElement>, strip = false) {
    if (e.button !== 0 || drag.current) return
    drag.current = {
      pointer: e.pointerId,
      start: vertical ? e.clientX : e.clientY,
      offset: request.current!.getBoundingClientRect()[dimension],
      length: host.current!.getBoundingClientRect()[dimension],
      strip,
    }
    // The strip disappears as soon as its pane reopens. Capture on the stable
    // container so the pointer can keep moving, even outside the editor.
    const target = strip ? host.current! : e.currentTarget
    target.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const current = drag.current
    if (current?.pointer !== e.pointerId) return
    const delta = (vertical ? e.clientX : e.clientY) - current.start
    if (!current.next && Math.abs(delta) < 3) return
    current.next = positionAt(current.offset + delta, current.length, position.size)
    show(current.next)
  }
  function finish(e: PointerEvent) {
    const current = drag.current
    if (current?.pointer !== e.pointerId) return
    drag.current = null
    show(undefined)
    if (e.type !== 'pointerup') return
    if (current.next) change(current.next)
    else if (current.strip) change({ size })
  }
  function strip(pane: Pane) {
    if (hidden !== pane) return null
    const isRequest = pane === 'request'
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
        {strip('request')}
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
        onDoubleClick={() => change({})}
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
        {hidden === 'response' ? (
          strip('response')
        ) : (
          <button
            className="collapse"
            data-tip=""
            aria-label="Collapse response"
            onClick={() => change({ size, hidden: 'response' })}
          >
            <ChevronDown />
          </button>
        )}
      </div>
    </div>
  )
}
