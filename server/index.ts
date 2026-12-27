import { fileURLToPath } from 'node:url'
import { start } from './http.ts'

export { createServer, run } from './http.ts'
if (process.argv[1] === fileURLToPath(import.meta.url)) await start()
