import { useEffect, useState } from 'react'

export function read<T>(key: string, fallback: T): T {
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
    localStorage.setItem('postie.' + key, JSON.stringify(value))
  }, [key, value])
  return [value, set] as const
}
