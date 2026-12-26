import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'

// Keep partial input separate from the number used to run a collection or saved in settings.
export function useNumberField(initial: number, min: number, max: number, save?: (n: number) => void) {
  const [text, setText] = useState(String(initial))
  const inRange = (s: string) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max
  function edit(next: string) {
    setText(next)
    if (inRange(next)) save?.(Number(next))
  }
  return { text, edit, min, max, value: Number(text), valid: inRange(text) }
}

export function NumberField({
  label,
  field,
}: {
  label: string
  field: ReturnType<typeof useNumberField>
}) {
  const id = useId()
  const { value, text, edit, min, max, valid } = field
  function step(amount: number) {
    const next = Number.isFinite(value) && text ? Math.trunc(value) + amount : min
    edit(String(Math.max(min, Math.min(max, next))))
  }
  return (
    <div className="numberField">
      <label htmlFor={id}>{label}</label>
      <div
        className="stepper"
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey || e.altKey || e.nativeEvent.isComposing) return
          if (e.key === 'ArrowUp') step(1)
          else if (e.key === 'ArrowDown') step(-1)
          else if (e.key === 'PageUp') step(10)
          else if (e.key === 'PageDown') step(-10)
          else if (e.key === 'Home') edit(String(min))
          else if (e.key === 'End') edit(String(max))
          else return
          e.preventDefault()
        }}
      >
        <input
          id={id}
          role="spinbutton"
          inputMode="numeric"
          autoComplete="off"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={valid ? value : undefined}
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : id + '-error'}
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        {[-1, 1].map((amount) => {
          const increase = amount > 0
          const action = (increase ? 'Increase ' : 'Decrease ') + label.toLowerCase()
          return (
            <button
              key={amount}
              type="button"
              aria-label={action}
              data-tip=""
              aria-keyshortcuts={increase ? 'ArrowUp' : 'ArrowDown'}
              disabled={valid && value === (increase ? max : min)}
              onClick={() => step(amount)}
            >
              {increase ? <Plus size={14} /> : <Minus size={14} />}
            </button>
          )
        })}
      </div>
      {!valid && (
        <small id={id + '-error'} className="fieldError" role="alert">
          Enter a whole number from {min} to {max}.
        </small>
      )}
    </div>
  )
}

export function TimeoutField({ value, save }: { value: number; save: (value: number) => void }) {
  const timeout = useNumberField(value, 1, 300000, save)
  return <NumberField label="Request timeout (ms)" field={timeout} />
}
