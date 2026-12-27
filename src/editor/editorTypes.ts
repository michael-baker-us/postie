import type { Entry } from '../model'

export const requestTabs = ['Params', 'Authorization', 'Headers', 'Body', 'Scripts', 'Settings']
export const responseTabs = ['Body', 'Cookies', 'Headers', 'Test Results']
export const responseModes = ['Pretty', 'Raw', 'Preview']
export const responseFormats = ['Auto', 'JSON', 'Text', 'JavaScript']

export type EditProps = { entry: Entry; change: (entry: Entry) => void }
export type UpdateRequest = (patch: Partial<NonNullable<Entry['request']>>) => void
export type RequestView = { tab: string; script: 'prerequest' | 'test' }
