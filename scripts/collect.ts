import { register } from 'node:module'
import { writeFileSync } from 'node:fs'
register('./instrument.ts', import.meta.url)
function save() {
  if (globalThis.__coverage__) {
    writeFileSync(
      new URL('../coverage/raw/node-' + process.pid + '.json', import.meta.url),
      JSON.stringify(globalThis.__coverage__),
    )
  }
}
process.on('exit', save)
if (process.argv[1]?.endsWith('/server/index.ts')) process.once('SIGTERM', () => process.exit())
