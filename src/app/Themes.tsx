import { Check, ChevronDown, Moon, Sun } from 'lucide-react'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { isDemo } from '../api'
import { useLocal } from '../preferences'
import '../styles/themes.css'
import type { Trigger } from '../ui/Popover'

const themes = [
  { id: 'light', name: 'Light', mode: 'light' },
  { id: 'github-light', name: 'GitHub Light', mode: 'light' },
  { id: 'solarized-light', name: 'Solarized Light', mode: 'light' },
  { id: 'latte', name: 'Catppuccin Latte', mode: 'light' },
  { id: 'dark', name: 'Dark', mode: 'dark' },
  { id: 'github-dark', name: 'GitHub Dark', mode: 'dark' },
  { id: 'solarized-dark', name: 'Solarized Dark', mode: 'dark' },
  { id: 'mocha', name: 'Catppuccin Mocha', mode: 'dark' },
  { id: 'nord', name: 'Nord', mode: 'dark' },
  { id: 'dracula', name: 'Dracula', mode: 'dark' },
  { id: 'monokai', name: 'Monokai', mode: 'dark' },
  { id: 'one-dark', name: 'One Dark', mode: 'dark' },
  { id: 'gruvbox', name: 'Gruvbox Dark', mode: 'dark' },
  { id: 'tokyo-night', name: 'Tokyo Night', mode: 'dark' },
] as const
type Theme = (typeof themes)[number]

export function useTheme() {
  const [id, setId] = useLocal('theme', isDemo ? 'dark' : 'light')
  const [preferred, setPreferred] = useLocal('preferredThemes', { light: 'light', dark: 'dark' })
  const [preview, setPreview] = useState<Theme>()
  const current = themes.find((theme) => theme.id === id) ?? themes[0]
  const opposite = current.mode === 'light' ? 'dark' : 'light'
  const alternate =
    themes.find((theme) => theme.mode === opposite && theme.id === preferred[opposite]) ??
    themes.find((theme) => theme.id === opposite)!
  function select(theme: Theme) {
    setId(theme.id)
    setPreferred({ ...preferred, [theme.mode]: theme.id })
  }
  return { current, alternate, displayed: preview ?? current, select, setPreview }
}
type ThemeState = ReturnType<typeof useTheme>

export function ThemeButtons({ theme, trigger }: { theme: ThemeState; trigger: Trigger }) {
  const { current, alternate, select } = theme
  return (
    <div className="themeButtons">
      <button
        data-tip=""
        aria-label="Toggle theme"
        aria-description={'Switch to ' + alternate.name}
        onClick={() => select(alternate)}
      >
        {current.mode === 'light' ? <Moon size={16} /> : <Sun size={16} />}
      </button>
      <button data-tip="" aria-label="Choose theme" aria-description={current.name} {...trigger}>
        <ChevronDown size={13} />
      </button>
    </div>
  )
}

export function ThemePicker({ theme, close }: { theme: ThemeState; close: () => void }) {
  const { current, select, setPreview } = theme
  const timer = useRef<number | undefined>(undefined)
  useLayoutEffect(
    () => () => {
      window.clearTimeout(timer.current)
      setPreview(undefined)
    },
    [setPreview],
  )
  return (
    <div className="themeGrid" onPointerLeave={() => setPreview(undefined)}>
      {themes.map((option, index) => (
        <Fragment key={option.id}>
          {themes[index - 1]?.mode !== option.mode && (
            <strong>
              {option.mode === 'light' ? <Sun size={13} /> : <Moon size={13} />}
              {option.mode === 'light' ? 'Light themes' : 'Dark themes'}
            </strong>
          )}
          <button
            aria-current={option === current}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse')
                timer.current = window.setTimeout(() => setPreview(option), 180)
            }}
            onPointerLeave={() => window.clearTimeout(timer.current)}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) setPreview(option)
            }}
            onBlur={() => setPreview(undefined)}
            onKeyDown={(event) => {
              if (!event.key.startsWith('Arrow')) return
              const grid = event.currentTarget.parentElement!
              const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length
              const moves: Record<string, number> = {
                ArrowLeft: -1,
                ArrowRight: 1,
                ArrowUp: -columns,
                ArrowDown: columns,
              }
              const step = moves[event.key]
              event.preventDefault()
              window.clearTimeout(timer.current)
              const next = (index + step + themes.length) % themes.length
              grid.querySelectorAll('button')[next].focus()
            }}
            onClick={() => {
              select(option)
              close()
            }}
          >
            <span
              className="themeSample"
              data-theme={option.id}
              data-mode={option.mode}
              aria-hidden="true"
            >
              <svg viewBox="0 0 48 32" fill="none">
                <path fill="var(--surface)" d="M0 0h48v7H0zm0 7h10v25H0z" />
                <path fill="var(--orange)" d="M10 0h14v2H10z" />
                <path fill="var(--blue)" d="M36 2h9v3h-9z" />
                <g strokeWidth="2.5" strokeLinecap="round">
                  <path stroke="var(--property)" d="M15 12h10m-6 10h6" />
                  <path stroke="var(--string)" d="M30 12h10m-6 5h7" />
                  <path stroke="var(--purple)" d="M19 17h10m-14 10h6" />
                  <path stroke="var(--number)" d="M30 22h5" />
                </g>
              </svg>
            </span>
            {option.name}
            {option === current && <Check className="blue" size={15} />}
          </button>
        </Fragment>
      ))}
    </div>
  )
}
