import { RotateCcw } from 'lucide-react'
import { statusOptions } from '../workspace/CollectionFilters'
import type { SidebarState } from '../workspace/useSidebar'
import { Dropdown } from '../ui/Dropdown'
import { splitAction } from '../editor/SplitControls'
import { requestPercent } from '../editor/SplitView'
import type { AppSettings } from './useSettings'

export function Choice<T extends string>({
  label,
  value,
  change,
  options,
}: {
  label: string
  value: T
  change: (value: T) => void
  options: (T | [T, string])[]
}) {
  return (
    <div className="settingRow">
      <span>{label}</span>
      <Dropdown label={label} value={value} options={options} change={(next) => change(next as T)} />
    </div>
  )
}

export function Toggle({
  label,
  checked,
  change,
}: {
  label: string
  checked: boolean
  change: () => void
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={change} />
      {label}
    </label>
  )
}

export function SizeSlider({
  label,
  value,
  min,
  max,
  change,
  reset,
  text,
}: {
  label: string
  value: number
  min: number
  max: number
  change: (value: number) => void
  reset: () => void
  text?: string
}) {
  const display = text ?? Math.round(value) + ' px'
  return (
    <div className="settingRow">
      <span>{label}</span>
      <div className="settingSize">
        <input
          type="range"
          aria-label={label}
          aria-valuetext={display}
          min={Math.min(min, max)}
          max={max}
          value={Math.round(value)}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
        <span>{display}</span>
        <button aria-label={'Reset ' + label.toLowerCase()} data-tip="" onClick={reset}>
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  )
}

export function SplitSetting({ settings }: { settings: AppSettings }) {
  const { layout, manual, sideBySide } = settings
  const { position, change } = layout
  const current = requestPercent(position)
  const percent = Math.round(current ?? (sideBySide ? 50 : layout.stackedDefault))
  const { label, disabled, next } = splitAction(position, sideBySide, manual)
  function size(value: number) {
    if (value === 0 || value === 100)
      change({ size: position.size, hidden: value === 0 ? 'request' : 'response' })
    else change({ size: value })
  }
  return (
    <>
      <SizeSlider
        label="Split ratio"
        min={0}
        max={100}
        value={percent}
        change={size}
        text={percent + '/' + (100 - percent)}
        reset={() => change({})}
      />
      <div className="splitPresets">
        <span>Request / response</span>
        {!disabled && <button onClick={() => change(next)}>{label}</button>}
      </div>
    </>
  )
}

export function StatusFilters({ navigation }: { navigation: SidebarState }) {
  const { section, statusFilters, setStatusFilters } = navigation
  if (section !== 'Collections') return <small>Switch to Collections to filter by tab status.</small>
  return (
    <div className="settingsStatuses" role="group" aria-label="Collection status filters">
      <small>Filter Collections by status · Match all selected</small>
      {statusOptions.map(({ name }) => {
        const selected = statusFilters.includes(name)
        return (
          <button
            key={name}
            aria-pressed={selected}
            onClick={() =>
              setStatusFilters(
                selected ? statusFilters.filter((f) => f !== name) : [...statusFilters, name],
              )
            }
          >
            {name}
          </button>
        )
      })}
    </div>
  )
}
