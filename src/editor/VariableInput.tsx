import { useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { missing, useVariablePicker } from './Variables'

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string
  change: (s: string) => void
  url?: boolean
  cell?: boolean
}
export function VariableInput({ value, change, url, cell = false, onKeyDown, ...props }: FieldProps) {
  const picker = useVariablePicker()
  const [scroll, setScroll] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (caret.current !== null) {
      input.current?.setSelectionRange(caret.current, caret.current)
      caret.current = null
    }
  })
  function suggest(el: HTMLInputElement, explicit = false) {
    if (el.selectionStart !== el.selectionEnd) return picker.close()
    const text = el.value
    picker.suggest(
      text,
      el.selectionStart ?? 0,
      (from) => {
        const rect = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        const canvas = document.createElement('canvas').getContext('2d')!
        canvas.font = style.font
        const width = canvas.measureText(text.slice(0, from)).width
        return {
          top: rect.top,
          bottom: rect.bottom,
          left:
            rect.left +
            parseFloat(style.paddingLeft) +
            Math.min(rect.width - 22, Math.max(0, width - el.scrollLeft)),
        }
      },
      (from, to, insert) => {
        caret.current = from + insert.length
        change(text.slice(0, from) + insert + text.slice(to))
      },
      explicit,
    )
  }
  const overlay = url || (cell && props.type !== 'password')
  const field = (
    <>
      {overlay && (
        <div aria-hidden style={{ transform: 'translateX(-' + scroll + 'px)' }}>
          {String(value)
            .split(/(\{\{[^{}]+\}\})/g)
            .map((s, i) => {
              if (i % 2 === 0) return s
              const name = s.slice(2, -2)
              return (
                <mark
                  key={i}
                  data-variable={name}
                  className={missing(picker.byName.get(name)) ? 'unresolved' : ''}
                >
                  {s}
                </mark>
              )
            })}
        </div>
      )}
      <input
        {...props}
        {...picker.aria}
        ref={input}
        value={value}
        autoComplete="off"
        onScroll={overlay ? (e) => setScroll(e.currentTarget.scrollLeft) : undefined}
        onMouseMove={
          overlay
            ? (e) =>
                picker.hover(
                  document
                    .elementsFromPoint(e.clientX, e.clientY)
                    .find(
                      (el) => el instanceof HTMLElement && el.dataset.variable,
                    ) as HTMLElement | null,
                )
            : undefined
        }
        onMouseLeave={() => picker.hover(null)}
        onChange={(e) => {
          change(e.target.value)
          suggest(e.currentTarget)
        }}
        onKeyDown={(e) => {
          if (!picker.keydown(e, () => suggest(e.currentTarget, true))) onKeyDown?.(e)
        }}
        onBlur={picker.close}
        onPointerDown={picker.close}
      />
      {picker.menu}
    </>
  )
  return cell && overlay ? <div className="variable-cell">{field}</div> : field
}
