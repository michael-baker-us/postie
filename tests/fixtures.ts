import type { TestContext } from 'node:test'
import type { AddressInfo } from 'node:net'
import type { RequestListener } from 'node:http'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export function tempDirectory(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'postie-test-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

export async function serve(t: TestContext, handler?: RequestListener) {
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    const closed = once(server, 'close')
    server.close()
    server.closeAllConnections()
    await closed
  })
  const { port } = server.address() as AddressInfo
  return { server, port, url: 'http://127.0.0.1:' + port }
}
