import { Columns2, Rows2 } from 'lucide-react'
import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { footerShortcuts, ShortcutKey, useFooterTooltip } from '../app/footerShortcuts'
import { requestPercent, type Layout, type ManualSplit, type SplitPreview } from './SplitView'

export function splitAction(position: Layout['position'], vertical: boolean, manual?: ManualSplit) {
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
  return { label, disabled, next: even ? restore : { size: 50 } }
}

type Control = 'orientation' | 'ratio'

export function SplitControls({
  layout,
  manual,
  toggleLayout,
  location = 'footer',
}: {
  layout: Layout
  manual?: ManualSplit
  toggleLayout: () => void
  location?: 'footer' | 'header' | 'menu'
}) {
  const { direction, change } = layout
  const footer = location === 'footer'
  const menu = location === 'menu'
  const orientationId = footer ? 'split-orientation' : 'header-orientation'
  const ratioId = footer ? 'split-ratio' : 'header-ratio'
  const [{ drag }, setPreview] = useState<SplitPreview>({})
  // Only the footer displays the live preview while the divider is moving.
  useImperativeHandle(footer ? layout.preview : null, () => setPreview, [])
  const { hint, triggers } = useFooterTooltip()
  const [clicked, setClicked] = useState<Control>()
  const timer = useRef<number | undefined>(undefined)
  const tip = menu ? undefined : drag ? 'ratio' : (hint ?? clicked)
  const showTip = !!tip
  useEffect(() => {
    if (!showTip) return
    function dismiss(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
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
  const { label, disabled, next } = splitAction(position, vertical, manual)
  const ratio = requestPercent(position) ?? (vertical ? 50 : layout.stackedDefault)
  const rounded = Math.round(ratio)
  // Leave a visible strip in the icon even when a pane is collapsed.
  const width = Math.max(1, Math.min(11, (12 * ratio) / 100))
  function feedback(control: Control) {
    setClicked(control)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setClicked(undefined), 1200)
  }
  return (
    <div
      className={menu ? 'choices' : 'layoutButtons'}
      role="group"
      aria-label="Request and response layout"
      onBlur={() => setClicked(undefined)}
    >
      <div className="orientationToggle" {...(!menu && triggers('orientation'))}>
        <button
          aria-label={orientationLabel}
          data-footer={footer ? 'orientation' : undefined}
          aria-keyshortcuts={footerShortcuts.orientation.aria}
          aria-describedby={tip === 'orientation' ? orientationId : undefined}
          onClick={() => {
            toggleLayout()
            if (!menu) feedback('orientation')
          }}
        >
          {vertical ? <Columns2 size={16} /> : <Rows2 size={16} />}
          {menu && (
            <>
              <span>{orientationLabel}</span>
              <ShortcutKey action="orientation" />
            </>
          )}
        </button>
        {tip === 'orientation' && (
          <div role="tooltip" id={orientationId} className="splitTip">
            <strong>{vertical ? 'Vertical split' : 'Horizontal split'}</strong>
            <ShortcutKey action="orientation" />
            <div aria-hidden="true">{orientationLabel}</div>
          </div>
        )}
      </div>
      <div className="splitToggle" {...(!menu && triggers('ratio'))}>
        <button
          className={drag ? 'resizing' : undefined}
          aria-label={label}
          data-footer={footer ? 'ratio' : undefined}
          aria-keyshortcuts={footerShortcuts.ratio.aria}
          aria-describedby={tip === 'ratio' ? ratioId : undefined}
          disabled={disabled}
          onClick={() => {
            change(next)
            if (!menu) feedback('ratio')
          }}
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <g transform={vertical ? undefined : 'rotate(90 8 8)'}>
              <rect x="1" y="2" width={width} height="12" rx="1.25" />
              <rect x={3 + width} y="2" width={12 - width} height="12" rx="1.25" />
            </g>
          </svg>
          {menu && (
            <>
              <span>
                {label}
                <small>
                  Request {rounded}% · Response {100 - rounded}%
                </small>
              </span>
              <ShortcutKey action="ratio" />
            </>
          )}
        </button>
        {tip === 'ratio' && (
          <div role="tooltip" id={ratioId} className="splitTip">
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
