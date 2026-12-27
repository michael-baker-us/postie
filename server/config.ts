import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const port = Number(process.env.PORT || 3210)
export const origin = 'http://127.0.0.1:' + port
export const home = path.resolve(process.env.POSTIE_HOME || path.join(root, 'workspace'))
