import { useRef, useState } from 'react'
import { updateSplit, type Layout, type LegacySplitSizes, type SplitState } from '../editor/SplitView'
import type { Config } from '../model'
import { read, useLocal, useStoredState } from '../preferences'
import { useFonts } from './Fonts'
import { useTheme } from './Themes'

export function useSettings() {
  const theme = useTheme()
  const fonts = useFonts()
  const [appSize, setAppSize] = useLocal<'Small' | 'Medium' | 'Large'>('appSize', 'Medium')
  const [config, setConfig] = useLocal<Config>('config', { timeout: 30000, redirects: true })
  const [sideBySide, setSideBySide] = useLocal('sideBySide', false)
  const direction = sideBySide ? 'vertical' : 'horizontal'
  const [split, setSplit] = useStoredState<SplitState>('split', () => {
    const saved = read<SplitState | null>('split', null)
    if (saved) return saved
    const old = read<LegacySplitSizes>('splitSizes', {})
    return { size: old[direction], hidden: old.hidden?.[direction], manual: old.manual?.[direction] }
  })
  const splitPreview: Layout['preview'] = useRef(null)
  const [stackedDefault, setStackedDefault] = useState(36)
  function toggleLayout() {
    // Freeze the responsive default at its current percentage before changing axes.
    if (split.size == null) setSplit({ ...split, size: sideBySide ? 50 : stackedDefault })
    setSideBySide(!sideBySide)
  }
  const layout: Layout = {
    direction,
    preview: splitPreview,
    stackedDefault,
    setStackedDefault,
    position: split,
    change: (position) => setSplit((previous) => updateSplit(previous, position)),
  }
  const [autocomplete, setAutocomplete] = useLocal('autocomplete', true)
  const response = {
    tab: useLocal('responseTab', 'Body'),
    mode: useLocal('responseMode', 'Pretty'),
    wrap: useLocal('responseWrap', true),
    format: useLocal('responseFormat', 'Auto'),
  }
  const [consoleOpen, showConsole] = useLocal('consoleOpen', false)
  const [consoleMaximum, setConsoleMaximum] = useState(window.innerHeight)
  const [consoleHeight, setConsoleHeight] = useLocal<number | null>('consoleHeight', null)

  return {
    theme,
    fonts,
    appSize,
    setAppSize,
    config,
    setConfig,
    sideBySide,
    layout,
    manual: split.manual,
    toggleLayout,
    autocomplete,
    setAutocomplete,
    response,
    consoleOpen,
    showConsole,
    consoleMaximum,
    setConsoleMaximum,
    consoleHeight,
    setConsoleHeight,
  }
}
export type AppSettings = ReturnType<typeof useSettings>
