import { useEffect, useState } from 'react'
import { isDemo } from './api'

export function read<T>(key: string, fallback: T): T {
  if (isDemo) return fallback
  try {
    return JSON.parse(localStorage.getItem('postie.' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function useLocal<T>(key: string, initial: T) {
  return useStoredState(key, () => read(key, initial))
}
export function useStoredState<T>(key: string, load: () => T) {
  const [value, set] = useState<T>(load)
  useEffect(() => {
    if (!isDemo) localStorage.setItem('postie.' + key, JSON.stringify(value))
  }, [key, value])
  return [value, set] as const
}
