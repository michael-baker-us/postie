import type { Entry } from '../src/model'

export const development: Entry
export const samples: Entry[]
export const firstRequest: Entry
export function demo(url: URL, method: string, body: unknown): [number, Record<string, unknown>]
