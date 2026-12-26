import type { Entry } from '../model'

export type EditProps = { entry: Entry; change: (entry: Entry) => void }
export type UpdateRequest = (patch: Partial<NonNullable<Entry['request']>>) => void
export type RequestView = { tab: string; script: 'prerequest' | 'test' }
