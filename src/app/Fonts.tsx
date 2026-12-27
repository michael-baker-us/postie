import { Braces, Check, PanelsTopLeft, RotateCcw } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useLocal } from '../preferences'
import { useAppearancePreview } from './useAppearancePreview'

const groups = [
  {
    key: 'ui',
    label: 'Interface',
    icon: PanelsTopLeft,
    sample: 'Aa 0123',
    options: [
      { name: 'Inter', family: 'Inter, system-ui, sans-serif' },
      { name: 'IBM Plex Sans', family: '"IBM Plex Sans", system-ui, sans-serif' },
      { name: 'Source Sans 3', family: '"Source Sans 3", system-ui, sans-serif' },
      { name: 'Geist', family: 'Geist, system-ui, sans-serif' },
      { name: 'Roboto', family: 'Roboto, system-ui, sans-serif' },
      { name: 'System UI', family: 'system-ui, sans-serif' },
    ],
  },
  {
    key: 'code',
    label: 'Code & payloads',
    icon: Braces,
    sample: '0O 1l {}',
    options: [
      { name: 'JetBrains Mono', family: 'JetBrains, monospace' },
      { name: 'Fira Code', family: '"Fira Code", monospace' },
      { name: 'Source Code Pro', family: '"Source Code Pro", monospace' },
      { name: 'Cascadia Code', family: '"Cascadia Code", monospace' },
      { name: 'Geist Mono', family: '"Geist Mono", monospace' },
      { name: 'IBM Plex Mono', family: '"IBM Plex Mono", monospace' },
      { name: 'Roboto Mono', family: '"Roboto Mono", monospace' },
      { name: 'System Mono', family: 'ui-monospace, monospace' },
    ],
  },
] as const

export const fontNames = groups.flatMap((group) => group.options.map((option) => option.name))

type Group = (typeof groups)[number]
type Selection = Record<Group['key'], string>
const defaults = { ui: groups[0].options[0].name, code: groups[1].options[0].name }

export function useFonts() {
  const [saved, save] = useLocal<Selection>('fonts', defaults)
  const [preview, setPreview] = useState<Partial<Selection>>()
  function resolve(group: Group) {
    return group.options.find((option) => option.name === saved[group.key]) ?? group.options[0]
  }
  const current = { ui: resolve(groups[0]), code: resolve(groups[1]) }
  const names = { ui: current.ui.name, code: current.code.name }
  const custom = names.ui !== defaults.ui || names.code !== defaults.code
  const style = {
    '--font-ui': preview?.ui ?? current.ui.family,
    '--font-code': preview?.code ?? current.code.family,
  } as CSSProperties
  return { names, style, custom, save, setPreview }
}

export function FontPicker({ fonts }: { fonts: ReturnType<typeof useFonts> }) {
  const { names, save, custom, setPreview } = fonts
  const preview = useAppearancePreview(setPreview)
  return (
    <>
      <div className="choices fontChoices" onPointerLeave={() => setPreview(undefined)}>
        {groups.map(({ key, label, sample, icon: Icon, options }) => (
          <div key={key} role="group" aria-label={label}>
            <strong>
              <Icon size={14} />
              {label}
            </strong>
            {options.map(({ name, family }) => (
              <button
                key={name}
                style={{ fontFamily: family }}
                aria-current={names[key] === name}
                {...preview({ [key]: family })}
                onClick={() => {
                  setPreview(undefined)
                  save({ ...names, [key]: name })
                }}
              >
                {name}
                <span aria-hidden="true">{sample}</span>
                {names[key] === name && <Check className="blue" size={15} />}
              </button>
            ))}
          </div>
        ))}
      </div>
      <button className="resetFonts" disabled={!custom} onClick={() => save(defaults)}>
        <RotateCcw size={14} /> Reset fonts
      </button>
    </>
  )
}
