import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export function tempDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'postie-test-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

export async function serve(t, handler) {
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  })
  const { port } = server.address()
  return { server, port, url: 'http://127.0.0.1:' + port }
}
